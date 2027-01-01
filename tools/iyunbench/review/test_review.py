import copy
import os
import tempfile
import unittest
from review import FixtureRegistry,Workflow,digest,sign_fixture


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=os.path.join(self.tmp.name,"fixture.sqlite")
        self.sources={"fiction":"The imaginary library opens at noon."}
        self.registry=FixtureRegistry({
            "r1":{"principal":"p1","role":"reviewer","active":True,"key":b"1"*32},
            "r2":{"principal":"p2","role":"reviewer","active":True,"key":b"2"*32},
            "a":{"principal":"p3","role":"adjudicator","active":True,"key":b"3"*32}
        },{"fiction":{"sha256":digest(self.sources["fiction"]),"eligibility":"eligible"}})
        self.w=Workflow(self.path,self.registry)
        self.c={"candidate_id":"q-fiction","author_principal":"creator","question":"When does the fictional library open?",
                "answer":"noon","graph":{"nodes":["fictional-open"]},"rubric":{"fictional":"time"},
                "evidence":[{"source":"fiction","start":31,"end":35,"quote":self.sources["fiction"][31:35],"source_sha256":digest(self.sources["fiction"])}]}
    def tearDown(self):
        self.w.db.close();self.tmp.cleanup()
    def evidence(self,decisions=("approve","approve"),adjudication="approve",conflict=False):
        expected=self.w.issue(self.c,self.sources)
        reviews=[sign_fixture(self.registry,rid,{**expected,"decision":decision,"rationale":"Reviewed fictional annotation","conflicted":conflict})
                 for rid,decision in zip(("r1","r2"),decisions)]
        final=sign_fixture(self.registry,"a",{**expected,"stage":"adjudication","review_sha256":sorted(map(digest,reviews)),
                          "decision":adjudication,"rationale":"Reviewed both signed records","conflicted":False})
        return expected["nonce"],reviews,final
    def finish(self,rec):
        return self.w.finish(self.c,self.sources,*rec)
    def test_consensus_and_replay(self):
        r=self.evidence()
        result=self.finish(r)
        self.assertEqual(result["status"],"fixture_consensus")
        self.assertFalse(result["real_gold_activated"])
        with self.assertRaises(ValueError):self.finish(r)
        self.w.db.close()
        self.w=Workflow(self.path,self.registry)
        with self.assertRaises(ValueError):self.finish(r)
    def test_disagreement_and_adjudicator_hold(self):
        self.assertEqual(self.finish(self.evidence(("approve","reject")))["status"],"held_for_revision")
        self.assertEqual(self.finish(self.evidence(adjudication="hold"))["status"],"held_for_revision")
    def test_identity(self):
        self.c["author_principal"]="p1";r=self.evidence()
        with self.assertRaises(ValueError):self.finish(r)
        self.c["author_principal"]="creator";r=self.evidence()
        r[1][1]=r[1][0]
        with self.assertRaises(ValueError):self.finish(r)
        with self.assertRaises(ValueError):self.finish(self.evidence(conflict=True))
    def test_missing_or_held_source(self):
        r=self.evidence()
        held=self.snapshot(source_hold=True)
        self.w.rotate(held)
        with self.assertRaises(ValueError):self.finish(r)
        with self.assertRaises(ValueError):self.w.finish(self.c,{},*r)
        altered=copy.deepcopy(self.c);altered["evidence"][0]["quote"]="not the quote"
        with self.assertRaises(ValueError):self.w.issue(altered,self.sources)
    def test_tamper_and_binding(self):
        for field in ("question","answer","graph","rubric"):
            original=copy.deepcopy(self.c)
            r=self.evidence()
            self.c[field]="edited" if isinstance(self.c[field],str) else {"edited":True}
            with self.assertRaises(ValueError):self.finish(r)
            self.c=original
        r=self.evidence();r[1][0]["body"]["rationale"]="changed review"
        with self.assertRaises(ValueError):self.finish(r)
        r=self.evidence();r[2]["body"]["review_sha256"]=[]
        with self.assertRaises(ValueError):self.finish(r)
    def test_reviewer_revoked_and_cross_round(self):
        r=self.evidence()
        r2=self.evidence()
        with self.assertRaises(ValueError):self.finish((r2[0],r[1],r[2]))
        self.w.rotate(self.snapshot(revoked=True))
        with self.assertRaises(ValueError):self.finish(r)
    def test_fail_closed(self):
        with self.assertRaises(ValueError):Workflow(":memory:",None)
        with self.assertRaises(ValueError):FixtureRegistry({}, {})
        duplicate={k:dict(v) for k,v in self.registry.entries.items()};duplicate["r2"]["principal"]="p1"
        with self.assertRaises(ValueError):FixtureRegistry(duplicate,{k:dict(v) for k,v in self.registry.sources.items()})

    def snapshot(self,source_hold=False,revoked=False):
        entries={k:dict(v) for k,v in self.registry.entries.items()}
        rules={k:dict(v) for k,v in self.registry.sources.items()}
        if source_hold:rules["fiction"]["eligibility"]="held"
        if revoked:entries["r2"]["active"]=False
        return FixtureRegistry(entries,rules)

    def test_mutation_regressions(self):
        entries={k:dict(v) for k,v in self.registry.entries.items()}
        rules={k:dict(v) for k,v in self.registry.sources.items()}
        new=FixtureRegistry(entries,rules)
        entries["r2"]["key"]=entries["r1"]["key"]
        entries["a"]["key"]=entries["r1"]["key"]
        entries["r1"]["principal"]="creator"
        rules["fiction"]["eligibility"]="held"
        self.assertEqual(new.identity,self.registry.identity)
        self.assertEqual(new.entries["r1"]["principal"],"p1")
        self.assertNotEqual(new.entries["r2"]["key"],new.entries["r1"]["key"])
        self.assertEqual(new.sources["fiction"]["eligibility"],"eligible")
        with self.assertRaises(TypeError):new.entries["r2"]["key"]=new.entries["r1"]["key"]
        with self.assertRaises(TypeError):new.sources["fiction"]["eligibility"]="held"
        with self.assertRaises(AttributeError):new.entries={}
        with self.assertRaises(ValueError):FixtureRegistry(entries,rules)

    def test_rotation_and_stale_worker(self):
        old=self.registry
        r=self.evidence()
        stale=Workflow(self.path,old)
        entries={k:dict(v) for k,v in old.entries.items()}
        rules={k:dict(v) for k,v in old.sources.items()}
        entries["r2"]["key"]=b"4"*32
        rotated=FixtureRegistry(entries,rules)
        with self.assertRaises(ValueError):Workflow(self.path,rotated)
        self.w.rotate(rotated)
        with self.assertRaises(ValueError):self.finish(r)
        with self.assertRaises(ValueError):stale.finish(self.c,self.sources,*r)
        with self.assertRaises(ValueError):stale.issue(self.c,self.sources)
        stale.db.close()
        with self.assertRaises(ValueError):self.w.rotate(old)
        self.registry=rotated
        self.assertEqual(self.finish(self.evidence())["status"],"fixture_consensus")


if __name__=="__main__":unittest.main()
