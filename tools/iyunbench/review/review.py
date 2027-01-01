"""Offline review gate. Synthetic registry only; does not activate a benchmark."""
import hashlib
import hmac
import json
import sqlite3
import secrets
from dataclasses import dataclass
from types import MappingProxyType


def require(condition,msg):
    if not condition:
        raise ValueError(msg)


def digest(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()).hexdigest()


def ident(value):
    return isinstance(value,str) and bool(value.strip()) and value==value.strip()


@dataclass(frozen=True, slots=True, init=False)
class FixtureRegistry:
    """Immutable trusted fixture snapshot; never supplied by candidate."""
    entries: object
    sources: object
    identity: str

    def __init__(self, entries, sources):
        require(type(entries) is dict and type(sources) is dict and entries and sources,
                "no trusted fixture configuration")
        principals, keys, copied, rules = set(), set(), {}, {}
        for rid, e in entries.items():
            require(ident(rid) and type(e) is dict and set(e)=={"principal","role","key","active"},"bad registry entry")
            e=dict(e)
            require(ident(e["principal"]) and e["role"] in {"reviewer","adjudicator"} and type(e["active"]) is bool,"bad identity")
            # Fixed key length also prevents equivalent HMAC keys with zero padding.
            require(type(e["key"]) is bytes and len(e["key"])==32,"fixture key must be exactly 32 bytes")
            require(e["principal"] not in principals and e["key"] not in keys,"nonindependent identities")
            principals.add(e["principal"]);keys.add(e["key"])
            copied[rid]=e
        for sid, r in sources.items():
            require(ident(sid) and type(r) is dict and set(r)=={"sha256","eligibility"},"bad source record")
            r=dict(r)
            require(type(r["sha256"]) is str and len(r["sha256"])==64 and all(c in "0123456789abcdef" for c in r["sha256"]) and r["eligibility"] in {"eligible","held"},"bad source rule")
            rules[sid]=r
        identity=digest({"version":2,"entries":{k:{**v,"key":hashlib.sha256(v["key"]).hexdigest()} for k,v in copied.items()},"sources":rules})
        object.__setattr__(self,"entries",MappingProxyType({k:MappingProxyType(v) for k,v in copied.items()}))
        object.__setattr__(self,"sources",MappingProxyType({k:MappingProxyType(v) for k,v in rules.items()}))
        object.__setattr__(self,"identity",identity)


def candidate_digest(c,sources,registry):
    require(type(c) is dict and set(c)=={"candidate_id","author_principal","question","answer","graph","rubric","evidence"},"bad candidate fields")
    for field in ("candidate_id","author_principal","question","answer"):
        require(ident(c[field]),"missing candidate field")
    require(type(c["graph"]) is dict and c["graph"] and type(c["rubric"]) is dict and c["rubric"],"missing graph/rubric")
    require(type(c["evidence"]) is list and c["evidence"],"missing evidence")
    spans=set()
    for e in c["evidence"]:
        require(type(e) is dict and set(e)=={"source","start","end","quote","source_sha256"},"bad evidence")
        sid,a,b=e["source"],e["start"],e["end"]
        require(ident(sid) and sid in sources and sid in registry.sources,"missing source")
        text=sources[sid]; rule=registry.sources[sid]
        require(isinstance(text,str) and set(rule)=={"sha256","eligibility"},"bad source record")
        require(rule["eligibility"]=="eligible" and rule["sha256"]==digest(text)==e["source_sha256"],"held or mismatched source")
        require(type(a) is int and type(b) is int and 0<=a<b<=len(text) and e["quote"]==text[a:b],"incorrect quote or bounds")
        require((sid,a,b) not in spans,"duplicate evidence");spans.add((sid,a,b))
    return digest(c)


def sign_fixture(registry, reviewer_id, body):
    """Available only to trusted fixture operator, not candidate process."""
    require(isinstance(registry,FixtureRegistry) and reviewer_id in registry.entries,"untrusted registry/reviewer")
    e=registry.entries[reviewer_id]
    require(type(body) is dict and body.get("registry_sha")==registry.identity and e["active"],"inactive or wrong registry snapshot")
    return {"reviewer_id":reviewer_id,"body":body,"signature":hmac.new(e["key"],digest({"reviewer_id":reviewer_id,"body":body}).encode(),hashlib.sha256).hexdigest()}


def verify(registry, signed, role, candidate, expected):
    require(type(signed) is dict and set(signed)=={"reviewer_id","body","signature"},"bad review envelope")
    rid=signed["reviewer_id"]
    require(ident(rid) and rid in registry.entries,"unknown reviewer")
    e=registry.entries[rid]
    require(e["active"] and e["role"]==role and e["principal"]!=candidate["author_principal"],"inactive, wrong role or self review")
    b=signed["body"]
    require(type(b) is dict and set(b)==set(expected)|{"decision","rationale","conflicted"},"bad review fields")
    require(all(b[k]==v for k,v in expected.items()),"review binding mismatch")
    require(b["decision"] in ("approve","reject","hold") and ident(b["rationale"]) and type(b["conflicted"]) is bool,"bad review outcome")
    require(not b["conflicted"],"declared reviewer conflict")
    require(isinstance(signed["signature"],str) and hmac.compare_digest(signed["signature"],sign_fixture(registry,rid,b)["signature"]),"tampered record")
    return e["principal"],b["decision"]


class Workflow:
    def __init__(self,db_path,registry):
        require(isinstance(registry,FixtureRegistry),"no authorized trust registry; real mode unavailable")
        self._registry=registry
        self.db=sqlite3.connect(db_path,isolation_level=None)
        self.db.execute("CREATE TABLE IF NOT EXISTS rounds_v2 (nonce TEXT PRIMARY KEY, candidate_id TEXT NOT NULL, candidate_sha TEXT NOT NULL, registry_sha TEXT NOT NULL, consumed INTEGER NOT NULL DEFAULT 0)")
        self.db.execute("CREATE TABLE IF NOT EXISTS consumed (receipt_sha TEXT PRIMARY KEY)")
        self.db.execute("CREATE TABLE IF NOT EXISTS registries_v2 (identity TEXT PRIMARY KEY, active INTEGER NOT NULL)")
        self.db.execute("BEGIN IMMEDIATE")
        try:
            row=self.db.execute("SELECT identity FROM registries_v2 WHERE active=1").fetchone()
            if row is None:
                self.db.execute("INSERT INTO registries_v2 VALUES (?,1)",(registry.identity,))
            else:
                require(row==(registry.identity,),"registry changed; explicit rotation required")
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK"); self.db.close();raise

    @property
    def registry(self):
        return self._registry

    def _current(self):
        require(self.db.execute("SELECT identity FROM registries_v2 WHERE active=1").fetchone()==(self.registry.identity,),"stale registry snapshot")

    def rotate(self,new_registry):
        """Trusted operator only; invalidate every outstanding round, never revive past snapshots."""
        require(isinstance(new_registry,FixtureRegistry),"invalid registry")
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self._current()
            require(self.db.execute("SELECT 1 FROM registries_v2 WHERE identity=?",(new_registry.identity,)).fetchone() is None,"registry snapshot already used")
            self.db.execute("UPDATE registries_v2 SET active=0 WHERE active=1")
            self.db.execute("UPDATE rounds_v2 SET consumed=1 WHERE consumed=0")
            self.db.execute("INSERT INTO registries_v2 VALUES (?,1)",(new_registry.identity,))
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK");raise
        self._registry=new_registry

    def issue(self,candidate,sources):
        sha=candidate_digest(candidate,sources,self.registry)
        nonce=secrets.token_hex(32)
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self._current()
            self.db.execute("INSERT INTO rounds_v2(nonce,candidate_id,candidate_sha,registry_sha) VALUES(?,?,?,?)",(nonce,candidate["candidate_id"],sha,self.registry.identity))
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK");raise
        return {"nonce":nonce,"candidate_sha":sha,"registry_sha":self.registry.identity,"stage":"review"}
    def finish(self,candidate,sources,nonce,reviews,adjudication):
        sha=candidate_digest(candidate,sources,self.registry)
        require(ident(nonce) and type(reviews) is list and len(reviews)==2,"need two reviews")
        review_expected={"nonce":nonce,"candidate_sha":sha,"registry_sha":self.registry.identity,"stage":"review"}
        pairs=[verify(self.registry,v,"reviewer",candidate,review_expected) for v in reviews]
        require(pairs[0][0]!=pairs[1][0],"reviewers not independent")
        review_hashes=sorted(digest(v) for v in reviews)
        adjud_expected={"nonce":nonce,"candidate_sha":sha,"registry_sha":self.registry.identity,"stage":"adjudication","review_sha256":review_hashes}
        who,decision=verify(self.registry,adjudication,"adjudicator",candidate,adjud_expected)
        require(who not in {x[0] for x in pairs},"adjudicator not independent")
        unanimous=all(x[1]=="approve" for x in pairs)
        status="fixture_consensus" if unanimous and decision=="approve" else "held_for_revision"
        receipts=review_hashes+[digest(adjudication)]
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self._current()
            row=self.db.execute("SELECT candidate_id,candidate_sha,registry_sha,consumed FROM rounds_v2 WHERE nonce=?",(nonce,)).fetchone()
            require(row==(candidate["candidate_id"],sha,self.registry.identity,0),"unknown/replayed/mismatched round")
            for receipt in receipts:
                require(self.db.execute("SELECT 1 FROM consumed WHERE receipt_sha=?",(receipt,)).fetchone() is None,"replayed receipt")
                self.db.execute("INSERT INTO consumed VALUES (?)",(receipt,))
            self.db.execute("UPDATE rounds_v2 SET consumed=1 WHERE nonce=?",(nonce,))
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
        return {"status":status,"candidate_sha":sha,"registry_sha":self.registry.identity,"review_sha256":review_hashes,"adjudication_sha256":receipts[-1],"real_gold_activated":False}
