import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import source_intake as m

class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.root.chmod(0o700)
        self.evidence=self.root/"evidence";self.evidence.mkdir()
        self.raw=m.serialize({"title":"FICTIONAL Three Lanterns","versionTitle":"Original fictional tests 2027","language":"en","license":"CC0","versionSource":"https://example.test/origin","text":[["one","","two"],["three","  "]]})
        self.item={"title":"FICTIONAL Three Lanterns","edition":"Original fictional tests 2027","side":"english","genre":"Fiction","license":"CC0","sourceOrigin":"https://example.test/origin","sourceURL":"https://example.test/source","sha256":m.sha(self.raw),"bytes":len(self.raw),"segments":3,"evidenceClass":"fictional","publisherEvidence":["https://example.test/legal"],"ownerScopeCandidateOnly":True,**{k:False for k in ("currentByteVerified","localInferenceAllowed","goldApproved","rankable","trainingAllowed","publicationAllowed","remoteTransferAllowed")}}
        self.item["packet"]=self.item["sha256"]+".json"
        self.queue=self.root/"queue.json";self.refresh_queue()
        self.src=self.root/self.item["packet"];self.src.write_bytes(self.raw)
        self.key=b"\x93"*32;self.keypath=self.root/"key";self.keypath.write_bytes(self.key);self.keypath.chmod(0o600)
        self.approval=m.approval_fields(self.item,self.qsha,True)|{"operator":"FICTIONAL local operator fixture","reviewedDate":"2027-01-01","attribution":"FICTIONAL original text, no real edition","licensingNotes":"Original fictional evidence, not real license approval","licenseURL":m.CC0_URL,"exactVersionURL":"https://example.test/version","exactEditionManuallyReviewed":True,"localUseManuallyApproved":True,"competingEvidenceResolved":True}
        self.approval["evidence"]=[]
        for role,raw,url in (("exact-version",b"Fictional version declaration","https://example.test/version"),("version-rights",b"Fictional rights declaration","https://example.test/legal")):
            h=m.sha(raw);(self.evidence/(h+".evidence")).write_bytes(raw)
            self.approval["evidence"].append({"role":role,"url":url,"sha256":h,"bytes":len(raw)})
        self.ap=self.root/"approval.json";self.sign_approval()
        self.store=self.root/"store"
    def refresh_queue(self):
        self.queue.write_bytes(m.serialize({"candidates":[self.item]}))
        self.qsha=m.sha(self.queue.read_bytes())
    def sign_approval(self):
        self.approval.pop("approvalMAC",None)
        self.approval["approvalMAC"]=m.sign(self.approval,self.key,m.APPROVAL_SCHEMA)
        self.ap.write_bytes(m.serialize(self.approval))
    def make(self, **kwargs):
        args=dict(item=self.item,queue_sha=self.qsha,approval_blob=self.ap.read_bytes(),raw=self.raw,key=self.key,fixture=True,evidence_dir=self.evidence)
        args.update(kwargs)
        return m.construct(**args)
    def go(self):
        return m.activate(self.item,self.qsha,self.ap.read_bytes(),self.raw,self.key,True,self.evidence,self.store)
    def verify(self):
        return m.verify_store(self.item,self.qsha,self.key,True,self.store)
    def cli(self,*args):
        return subprocess.run([sys.executable,str(Path(m.__file__).resolve()),"--queue",str(self.queue),"--fixture",*args],capture_output=True,text=True)
    def test_pinned_production_queue_identity(self):
        p=Path(m.__file__).with_name("rights_queue.json")
        b=p.read_bytes();self.assertEqual(m.sha(b),m.QUEUE_SHA)
        rows=json.loads(b)["candidates"]
        self.assertEqual(len(rows),232)
        for row in rows:
            actual,qsha=m.candidate_from_queue(p,row["sha256"])
            self.assertEqual(actual,row);self.assertEqual(qsha,m.QUEUE_SHA)
    def test_unpinned_queue_rejected_production(self):
        with self.assertRaisesRegex(m.IntakeError,"pinned rights"):m.candidate_from_queue(self.queue,self.item["sha256"])
    def test_fiction_only(self):
        self.item["title"]="Real-looking title";self.refresh_queue()
        with self.assertRaisesRegex(m.IntakeError,"fictional"):m.candidate_from_queue(self.queue,self.item["sha256"],True)
    def test_candidate_duplicate_digest(self):
        self.queue.write_bytes(m.serialize({"candidates":[self.item,self.item]}))
        with self.assertRaisesRegex(m.IntakeError,"ambiguous"):m.candidate_from_queue(self.queue,self.item["sha256"],True)
    def test_candidate_activated(self):
        self.item["localInferenceAllowed"]=True;self.refresh_queue()
        with self.assertRaisesRegex(m.IntakeError,"already activated"):m.candidate_from_queue(self.queue,self.item["sha256"],True)
    def test_bad_candidate_license(self):
        self.item["license"]="CC-BY-NC";self.refresh_queue()
        with self.assertRaisesRegex(m.IntakeError,"unsupported"):m.candidate_from_queue(self.queue,self.item["sha256"],True)
    def test_unknown_candidate(self):
        with self.assertRaisesRegex(m.IntakeError,"absent"):m.candidate_from_queue(self.queue,"0"*64,True)
    def test_approval_wrong_digest_resigned(self):
        self.approval["sourceSHA256"]="a"*64;self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"sourceSHA256"):self.make()
    def test_approval_wrong_title_resigned(self):
        self.approval["title"]="Other";self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"title"):self.make()
    def test_approval_wrong_queue_resigned(self):
        self.approval["queueSHA256"]="a"*64;self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"queueSHA256"):self.make()
    def test_approval_wrong_license_resigned(self):
        self.approval["declaredLicense"]="CC-BY";self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"declaredLicense"):self.make()
    def test_approval_wrong_scope_resigned(self):
        self.approval["publicationAllowed"]=True;self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"publicationAllowed"):self.make()
    def test_missing_manual_review(self):
        self.approval["exactEditionManuallyReviewed"]=False;self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"explicit independent review"):self.make()
    def test_wrong_license_revision(self):
        self.approval["licenseURL"]="https://creativecommons.org/licenses/by-nc/4.0/";self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"license revision"):self.make()
    def test_missing_attribution(self):
        self.approval["attribution"]=" ";self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"attribution"):self.make()
    def test_evidence_tampering(self):
        d=self.approval["evidence"][0];(self.evidence/(d["sha256"]+".evidence")).write_bytes(b"bad")
        with self.assertRaisesRegex(m.IntakeError,"evidence bytes"):self.make()
    def test_duplicate_evidence(self):
        self.approval["evidence"].append(self.approval["evidence"][0]);self.sign_approval()
        with self.assertRaisesRegex(m.IntakeError,"duplicate evidence"):self.make()
    def test_approval_MAC_tamper(self):
        self.approval["attribution"]="Changed"
        with self.assertRaisesRegex(m.IntakeError,"MAC mismatch"):self.make(approval_blob=m.serialize(self.approval))
    def test_wrong_operator_key(self):
        with self.assertRaisesRegex(m.IntakeError,"MAC mismatch"):self.make(key=b"x"*32)
    def test_wrong_bytes(self):
        with self.assertRaisesRegex(m.IntakeError,"digest or size"):self.make(raw=self.raw+b" ")
    def test_valid_digest_but_wrong_edition(self):
        j=m.parse(self.raw);j["versionTitle"]="different exact edition"
        blob=m.serialize(j);r=self.item|{"sha256":m.sha(blob),"bytes":len(blob)}
        with self.assertRaisesRegex(m.IntakeError,"exact title/version"):m.segments(r,blob)
    def test_valid_digest_but_wrong_license(self):
        j=m.parse(self.raw);j["license"]="Restricted"
        blob=m.serialize(j);r=self.item|{"sha256":m.sha(blob),"bytes":len(blob)}
        with self.assertRaisesRegex(m.IntakeError,"exact title/version"):m.segments(r,blob)
    def test_valid_digest_but_wrong_leaf_count(self):
        j=m.parse(self.raw);j["text"].append("four")
        blob=m.serialize(j);r=self.item|{"sha256":m.sha(blob),"bytes":len(blob)}
        with self.assertRaisesRegex(m.IntakeError,"segment count"):m.segments(r,blob)
    def test_malformed_duplicate_json(self):
        with self.assertRaisesRegex(m.IntakeError,"duplicate JSON"):m.parse(b'{"a":1,"a":2}')
    def test_invalid_text_leaf(self):
        j=m.parse(self.raw);j["text"].append(3)
        blob=m.serialize(j);r=self.item|{"sha256":m.sha(blob),"bytes":len(blob)}
        with self.assertRaisesRegex(m.IntakeError,"unsupported source text leaf"):m.segments(r,blob)
    def test_correct_exact_segment_pin(self):
        r,s,a=self.make();data=json.loads(s)
        self.assertEqual([x["coordinate"] for x in data["segments"]],[[1,1],[1,3],[2,1]])
        self.assertEqual(data["segments"][1]["segmentSHA256"],m.sha(b"two"))
        self.assertNotIn(b'"two"',s)
        self.assertEqual(r["segmentsSHA256"],m.sha(s))
        self.assertFalse(r["localInferenceAllowed"]);self.assertFalse(r["goldApproved"]);self.assertTrue(r["fixture"])
    def test_real_import_no_fixture_promotion(self):
        with self.assertRaisesRegex(m.IntakeError,"fixture"):self.make(fixture=False)
    def test_store_happy_idempotent(self):
        r=self.go();self.assertEqual(r,self.verify());self.assertEqual(r,self.go())
        self.assertTrue((self.store/r["rawPath"]).is_file());self.assertTrue((self.store/r["approvalPath"]).is_file())
    def test_store_tampered_raw(self):
        r=self.go();(self.store/r["rawPath"]).write_bytes(b"bad")
        with self.assertRaisesRegex(m.IntakeError,"digest or size"):self.verify()
    def test_store_tampered_segment(self):
        r=self.go();(self.store/r["segmentsPath"]).write_bytes(b"bad")
        with self.assertRaisesRegex(m.IntakeError,"segment manifest"):self.verify()
    def test_store_tampered_approval(self):
        r=self.go();(self.store/r["approvalPath"]).write_bytes(b"bad")
        with self.assertRaises(m.IntakeError):self.verify()
    def test_store_tampered_record(self):
        r=self.go();r["attribution"]="fake";(self.store/"records"/self.item["packet"]).write_bytes(m.serialize(r))
        with self.assertRaisesRegex(m.IntakeError,"MAC mismatch"):self.verify()
    def test_symlink_input(self):
        p=self.root/"link";p.symlink_to(self.src)
        with self.assertRaisesRegex(m.IntakeError,"symlink"):m.safe_read(p)
    def test_key_requires_private_permissions(self):
        self.keypath.chmod(0o644)
        with self.assertRaisesRegex(m.IntakeError,"private"):m.key_file(self.keypath)
    def test_conflicting_immutable_source_no_record(self):
        self.store.mkdir(mode=0o700);(self.store/"sources").mkdir(mode=0o700);(self.store/"sources"/self.item["packet"]).write_bytes(b"conflict")
        with self.assertRaisesRegex(m.IntakeError,"immutable existing"):self.go()
        self.assertFalse((self.store/"records"/self.item["packet"]).exists())
    def test_cli_end_to_end(self):
        base=["--source-sha",self.item["sha256"]]
        common=base+["--key",str(self.keypath),"--approval",str(self.ap),"--evidence-dir",str(self.evidence),"--source",str(self.src)]
        template=self.cli("template",*base);self.assertEqual(template.returncode,0,template.stderr)
        self.assertFalse(json.loads(template.stdout)["exactEditionManuallyReviewed"])
        unsigned=self.approval.copy();unsigned.pop("approvalMAC");self.ap.write_bytes(m.serialize(unsigned))
        sign_args=common[:-2]
        fail=self.cli("sign-approval",*sign_args);self.assertEqual(fail.returncode,2)
        signed=self.cli("sign-approval",*sign_args,"--confirm-reviewed");self.assertEqual(signed.returncode,0,signed.stderr)
        self.ap.write_bytes(signed.stdout.encode())
        v=self.cli("validate",*common);self.assertEqual(v.returncode,0,v.stderr);self.assertEqual(json.loads(v.stdout)["status"],"validated-not-imported")
        self.assertNotIn("recordMAC",json.loads(v.stdout))
        imp=self.cli("import",*common,"--store",str(self.store));self.assertEqual(imp.returncode,2)
        imp=self.cli("import",*common,"--store",str(self.store),"--confirm-private-local-use");self.assertEqual(imp.returncode,0,imp.stderr)
        ver=self.cli("verify-record",*base,"--key",str(self.keypath),"--store",str(self.store));self.assertEqual(ver.returncode,0,ver.stderr)
        self.assertEqual(json.loads(ver.stdout),json.loads(imp.stdout))
        self.assertFalse(json.loads(ver.stdout)["localInferenceAllowed"])
    def test_cli_init_key(self):
        p=self.root/"newkey";r=self.cli("init-key","--key",str(p));self.assertEqual(r.returncode,0,r.stderr)
        self.assertEqual(len(p.read_bytes()),32);self.assertEqual(p.stat().st_mode&0o777,0o600)
        self.assertEqual(self.cli("init-key","--key",str(p)).returncode,2)

if __name__=="__main__":unittest.main()
