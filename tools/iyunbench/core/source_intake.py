#!/usr/bin/env python3
"""Private, offline, one-edition-at-a-time scope intake. No network or indexing."""
import argparse
import hashlib
import hmac
import json
import os
import re
import stat
import sys
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

QUEUE_SHA = "68577d857f93b3141d72172f069bb4520bb113347d56cc85cd2eb3af7ba09900"
HASH_RE = re.compile(r"[0-9a-f]{64}\Z")
RECORD_SCHEMA = "iyun-local-scope-v1"
APPROVAL_SCHEMA = "iyun-source-approval-v1"
SEGMENTS_SCHEMA = "iyun-segments-v1"
ALLOWED = {"Public Domain", "CC0", "CC-BY"}
PD_URL = "https://creativecommons.org/publicdomain/mark/1.0/"
CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
CCBY_URLS = {"https://creativecommons.org/licenses/by/4.0/", "https://creativecommons.org/licenses/by/3.0/", "https://creativecommons.org/licenses/by/2.5/", "https://creativecommons.org/licenses/by/2.0/", "https://creativecommons.org/licenses/by/1.0/"}
LIMIT = 128 * 1024 * 1024

class IntakeError(ValueError):
    pass

def require(condition, message):
    if not condition:
        raise IntakeError(message)

def sha(blob):
    return hashlib.sha256(blob).hexdigest()

def canon(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")

def serialize(value):
    return canon(value)+b"\n"

def pairs(seq):
    result = {}
    for key, val in seq:
        require(key not in result, "duplicate JSON key")
        result[key] = val
    return result

def parse(blob):
    try:
        return json.loads(blob.decode("utf-8"), object_pairs_hook=pairs,
                          parse_constant=lambda _x: (_ for _ in ()).throw(IntakeError("non-finite JSON value")))
    except (UnicodeError, json.JSONDecodeError, RecursionError) as e:
        raise IntakeError("invalid UTF-8 JSON") from e

def is_hash(value):
    return type(value) is str and bool(HASH_RE.fullmatch(value))

def string(value):
    return type(value) is str and bool(value.strip())

def url(value):
    if not string(value) or any(ord(c) < 33 for c in value):
        return False
    try:
        u = urlsplit(value)
        return u.scheme == "https" and bool(u.hostname) and u.username is None and u.password is None
    except ValueError:
        return False

def origin_reference(value):
    # Archived versionSource is literal historical metadata, never dereferenced.
    # Legacy HTTP origins and the exact bare sefaria.org value remain pinned;
    # fresh evidence URLs and the actual export locator must be HTTPS.
    if value == "sefaria.org": return True
    if not string(value) or any(ord(c) < 33 for c in value): return False
    try:
        u=urlsplit(value)
        return u.scheme in ("http","https") and bool(u.hostname) and u.username is None and u.password is None
    except ValueError:
        return False

def safe_read(path, limit=LIMIT, private=False):
    path = Path(path)
    # Reject all symlink components; trusted locally owned directories are still required.
    absolute = path.absolute()
    for ancestor in [*absolute.parents, absolute]:
        require(not ancestor.is_symlink(), "symlink not allowed")
    require(absolute.is_file(), "expected an individual regular file")
    fd = os.open(absolute, os.O_RDONLY | os.O_NONBLOCK | getattr(os, "O_NOFOLLOW", 0))
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_size <= limit, "invalid or oversized input")
        if private:
            require((info.st_mode & 0o077) == 0 and info.st_uid == os.getuid(), "key must be private to local operator (chmod 600)")
        with os.fdopen(fd, "rb", closefd=False) as file:
            blob = file.read(limit+1)
        require(len(blob) <= limit and len(blob) == info.st_size, "input changed or exceeded limit")
        return blob
    finally:
        os.close(fd)

def read_json(path):
    return parse(safe_read(path))

def sign(obj, key, domain):
    return hmac.new(key, domain.encode()+b"\x00"+canon(obj), hashlib.sha256).hexdigest()

def check_mac(obj, key, domain, field):
    require(is_hash(obj.get(field)), "missing or malformed operator MAC")
    expected = sign({k:v for k,v in obj.items() if k != field}, key, domain)
    require(hmac.compare_digest(expected, obj[field]), "operator MAC mismatch")

def key_file(path):
    key = safe_read(path, 32, private=True)
    require(len(key)==32, "operator key must contain exactly 32 random bytes")
    return key

def candidate_from_queue(queue_path, digest, fixture=False):
    require(is_hash(digest), "invalid requested source SHA256")
    blob = safe_read(queue_path, 8*1024*1024)
    queue_sha = sha(blob)
    require(fixture or queue_sha == QUEUE_SHA, "prospective queue does not match pinned rights intake")
    queue = parse(blob)
    require(type(queue) is dict and type(queue.get("candidates")) is list, "invalid candidate queue")
    matches = [x for x in queue["candidates"] if type(x) is dict and x.get("sha256")==digest]
    require(len(matches)==1, "candidate digest absent or ambiguous")
    item = matches[0]
    for k in ("title","edition","side","genre","license","sourceOrigin","sourceURL","packet","evidenceClass"):
        require(string(item.get(k)), "incomplete candidate: "+k)
    require(sum(1 for x in queue["candidates"] if type(x) is dict and (x.get("title"),x.get("edition"),x.get("side")) == (item["title"],item["edition"],item["side"]))==1,"ambiguous exact edition")
    require(item["side"] in ("hebrew","english") and item["license"] in ALLOWED, "unsupported side/license")
    require(item["packet"] == digest+".json" and type(item.get("bytes")) is int and 0<item["bytes"]<=LIMIT and type(item.get("segments")) is int and item["segments"]>0, "invalid staged packet pin")
    require(url(item["sourceURL"]) and origin_reference(item["sourceOrigin"]), "invalid origin locator")
    require(type(item.get("publisherEvidence")) is list and len(item["publisherEvidence"])>0 and all(url(x) for x in item["publisherEvidence"]), "invalid publisher evidence references")
    require(item.get("ownerScopeCandidateOnly") is True and all(item.get(k) is False for k in ("currentByteVerified","localInferenceAllowed","goldApproved","rankable","trainingAllowed","publicationAllowed","remoteTransferAllowed")), "candidate already activated or invalid status")
    if fixture:
        require(item["title"].startswith("FICTIONAL ") and urlsplit(item["sourceURL"]).hostname=="example.test","fixture mode accepts only explicitly fictional input")
    else:
        u=urlsplit(item["sourceURL"])
        require(u.hostname=="storage.googleapis.com" and u.path.startswith("/sefaria-export/json/"), "source locator differs from pinned intake")
    return item, queue_sha

def identity(item):
    return {k:item[k] for k in ("title","edition","side")} | {"sourceSHA256":item["sha256"]}

def source_id(item):
    return sha(canon(identity(item)))

def expected_license(item, license_url):
    return ((item["license"]=="Public Domain" and license_url==PD_URL)
        or (item["license"]=="CC0" and license_url==CC0_URL)
        or (item["license"]=="CC-BY" and license_url in CCBY_URLS))

def approval_fields(item, queue_sha, fixture):
    return {"schema":APPROVAL_SCHEMA,"queueSHA256":queue_sha, **identity(item),
            "sourceURL":item["sourceURL"],"sourceOrigin":item["sourceOrigin"],
            "declaredLicense":item["license"],"purpose":"private-local-development-only",
            "fixture":fixture,"trainingAllowed":False,"remoteTransferAllowed":False,
            "publicationAllowed":False,"goldApproved":False,"rankable":False}

def validate_approval(a, item, queue_sha, fixture, evidence_dir, key=None):
    require(type(a) is dict,"invalid approval")
    required = approval_fields(item,queue_sha,fixture)
    for k,v in required.items():
        require(k in a and type(a[k]) is type(v) and a[k]==v,"approval identity or scope mismatch: "+k)
    for k in ("operator","reviewedDate","attribution","licensingNotes","licenseURL","exactVersionURL"):
        require(string(a.get(k)), "missing approval field: "+k)
    try: date.fromisoformat(a["reviewedDate"])
    except ValueError as e: raise IntakeError("invalid review date") from e
    require(a.get("exactEditionManuallyReviewed") is True and a.get("localUseManuallyApproved") is True and a.get("competingEvidenceResolved") is True, "explicit independent review and owner-purpose attestation required")
    require(expected_license(item,a["licenseURL"]) and url(a["exactVersionURL"]), "license revision or exact version locator unresolved")
    # Require a separate pinned evidence file for the exact publisher version and its rights,
    # including exact licensed identity reviewed manually; the software cannot verify legal truth.
    docs=a.get("evidence")
    require(type(docs) is list and len(docs)>=2 and len(docs)<=20, "need two or more independent pinned evidence files")
    roles=set(); seen=set(); doc_urls=set()
    for doc in docs:
        require(type(doc) is dict and set(doc)=={"role","url","sha256","bytes"}, "invalid evidence schema")
        require(doc["role"] in ("exact-version","version-rights","supplemental") and url(doc["url"]) and is_hash(doc["sha256"]) and type(doc["bytes"]) is int and 0<doc["bytes"]<=LIMIT, "invalid evidence pin")
        require(doc["sha256"] not in seen, "duplicate evidence file")
        blob=safe_read(Path(evidence_dir)/(doc["sha256"]+".evidence"))
        require(len(blob)==doc["bytes"] and sha(blob)==doc["sha256"], "evidence bytes mismatch")
        if doc["role"]=="exact-version": require(doc["url"]==a["exactVersionURL"], "exact version evidence locator mismatch")
        roles.add(doc["role"]);seen.add(doc["sha256"]);doc_urls.add(doc["url"])
    require({"exact-version","version-rights"}<=roles and len(doc_urls)>=2, "missing independent version/rights evidence locators")
    if key is not None: check_mac(a,key,APPROVAL_SCHEMA,"approvalMAC")
    return a

def segments(item, raw):
    require(len(raw)==item["bytes"] and sha(raw)==item["sha256"], "source byte digest or size mismatch")
    j=parse(raw)
    require(type(j) is dict, "unsupported edition JSON root")
    expected=(item["title"],item["edition"],{"hebrew":"he","english":"en"}[item["side"]],item["license"],item["sourceOrigin"])
    got=tuple(j.get(k) for k in ("title","versionTitle","language","license","versionSource"))
    require(got==expected,"source exact title/version/language/license/origin mismatch")
    require(type(j.get("text")) is list, "expected nested source text arrays")
    found=[]
    def walk(node, coordinate):
        require(len(coordinate)<=32,"source text nesting too deep")
        if type(node) is str:
            if node.strip():
                data=node.encode("utf-8")
                found.append({"coordinate":coordinate,"segmentSHA256":sha(data),"bytes":len(data)})
        elif type(node) is list:
            for i,child in enumerate(node,1): walk(child,coordinate+[i])
        else: raise IntakeError("unsupported source text leaf")
    walk(j["text"],[])
    require(len(found)==item["segments"], "source nonempty segment count mismatch")
    return {"schema":SEGMENTS_SCHEMA,"sourceID":source_id(item),"sourceSHA256":item["sha256"],"segments":found}

def construct(item, queue_sha, approval_blob, raw, key, fixture, evidence_dir):
    a=validate_approval(parse(approval_blob),item,queue_sha,fixture,evidence_dir,key)
    seg=serialize(segments(item,raw))
    record={"schema":RECORD_SCHEMA, **identity(item),"sourceID":source_id(item),"genre":item["genre"],
            "bytes":item["bytes"],"sourceOrigin":item["sourceOrigin"],"sourceURL":item["sourceURL"],
            "declaredLicense":item["license"],"licenseURL":a["licenseURL"],"attribution":a["attribution"],
            "publisherEvidence":item["publisherEvidence"],"exactVersionURL":a["exactVersionURL"],
            "rawPath":"sources/"+item["packet"],"segmentsPath":"segments/"+item["packet"],"segmentsSHA256":sha(seg),
            "leafCount":item["segments"],"queueSHA256":queue_sha,"approvalSHA256":sha(approval_blob),
            "approvalPath":"approvals/"+sha(approval_blob)+".json",
            "privateLocalDevelopmentOnly":True,"localInferenceAllowed":not fixture,"fixture":fixture,
            "trainingAllowed":False,"remoteTransferAllowed":False,"publicationAllowed":False,
            "goldApproved":False,"rankable":False,"actualByteVerified":True,"operatorAttestedRights":True}
    record["recordMAC"]=sign(record,key,RECORD_SCHEMA)
    return record, seg, a

def root_safe(root, create=False):
    root=Path(root).absolute()
    for p in [*root.parents,root]: require(not p.is_symlink(),"store symlink rejected")
    if create: root.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(root.is_dir() and root.stat().st_uid==os.getuid() and not (root.stat().st_mode&0o077), "store must be operator-owned private directory (chmod 700)")
    return root

def write_immutable(path, data):
    path=Path(path); parent=path.parent
    parent.mkdir(mode=0o700,exist_ok=True)
    root_safe(parent)
    if path.exists() or path.is_symlink():
        require(safe_read(path)==data,"immutable existing file differs")
        return
    # Temp file is private; hardlink publishes atomically without overwriting an existing name.
    fd,tmp=tempfile.mkstemp(prefix=".intake-",dir=parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(data);f.flush();os.fsync(f.fileno())
        try: os.link(tmp,path,follow_symlinks=False)
        except FileExistsError: require(safe_read(path)==data,"immutable file race conflict")
        d=os.open(parent,os.O_DIRECTORY)
        try: os.fsync(d)
        finally: os.close(d)
    finally: os.unlink(tmp)

def activate(item, queue_sha, approval_blob, raw, key, fixture, evidence_dir, store):
    record, seg, approval = construct(item,queue_sha,approval_blob,raw,key,fixture,evidence_dir)
    root=root_safe(store,create=True)
    # evidence/source/segments become active ONLY when exact record is committed last.
    for doc in approval["evidence"]:
        blob=safe_read(Path(evidence_dir)/(doc["sha256"]+".evidence"))
        require(sha(blob)==doc["sha256"] and len(blob)==doc["bytes"],"evidence changed")
        write_immutable(root/"evidence"/(doc["sha256"]+".evidence"),blob)
    write_immutable(root/record["approvalPath"],approval_blob)
    write_immutable(root/record["rawPath"],raw)
    write_immutable(root/record["segmentsPath"],seg)
    write_immutable(root/"records"/item["packet"],serialize(record))
    return record

def verify_store(item, queue_sha, key, fixture, store):
    root=root_safe(store)
    stored_blob=safe_read(root/"records"/item["packet"])
    record=parse(stored_blob)
    require(type(record) is dict,"invalid record")
    check_mac(record,key,RECORD_SCHEMA,"recordMAC")
    require(record.get("sourceSHA256")==item["sha256"] and is_hash(record.get("approvalSHA256")),"record identity invalid")
    raw=safe_read(root/"sources"/item["packet"])
    approval_blob=safe_read(root/"approvals"/(record["approvalSHA256"]+".json"))
    expected, seg, _=construct(item,queue_sha,approval_blob,raw,key,fixture,root/"evidence")
    require(stored_blob==serialize(expected),"stored record differs from recomputed exact scope")
    require(safe_read(root/"segments"/item["packet"])==seg,"stored segment manifest integrity mismatch")
    return expected

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--queue",default=str(Path(__file__).with_name("rights_queue.json")))
    p.add_argument("--fixture",action="store_true",help="fictional only: never enables real inference")
    sp=p.add_subparsers(dest="cmd",required=True)
    k=sp.add_parser("init-key");k.add_argument("--key",required=True)
    for name in ("template","sign-approval","validate","import","verify-record"):
        q=sp.add_parser(name);q.add_argument("--source-sha",required=True)
        if name!="template":q.add_argument("--key",required=True)
        if name in ("sign-approval","validate","import"):
            q.add_argument("--approval",required=True);q.add_argument("--evidence-dir",required=True)
        if name in ("validate","import"):q.add_argument("--source",required=True)
        if name in ("import","verify-record"):q.add_argument("--store",required=True)
        if name=="sign-approval":q.add_argument("--confirm-reviewed",action="store_true")
        if name=="import":q.add_argument("--confirm-private-local-use",action="store_true")
    a=p.parse_args(argv)
    if a.cmd=="init-key":
        path=Path(a.key);require(not path.exists() and not path.is_symlink(),"key path already exists")
        root_safe(path.absolute().parent)
        fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,"O_NOFOLLOW",0),0o600)
        with os.fdopen(fd,"wb") as f:f.write(os.urandom(32))
        return 0
    item, qsha=candidate_from_queue(a.queue,a.source_sha,a.fixture)
    if a.cmd=="template":
        out=approval_fields(item,qsha,a.fixture)|{"operator":"","reviewedDate":"","attribution":"","licensingNotes":"","licenseURL":"","exactVersionURL":"","exactEditionManuallyReviewed":False,"localUseManuallyApproved":False,"competingEvidenceResolved":False,"evidence":[]}
    else:
        key=key_file(a.key)
        if a.cmd=="sign-approval":
            require(a.confirm_reviewed,"explicit operator confirmation required")
            out=validate_approval(read_json(a.approval),item,qsha,a.fixture,a.evidence_dir)
            require("approvalMAC" not in out,"approval already signed")
            out["approvalMAC"]=sign(out,key,APPROVAL_SCHEMA)
        elif a.cmd=="verify-record":
            out=verify_store(item,qsha,key,a.fixture,a.store)
        else:
            require(Path(a.source).name==item["packet"],"unexpected source filename")
            raw=safe_read(a.source);ap=safe_read(a.approval)
            if a.cmd=="validate":
                out,_,_=construct(item,qsha,ap,raw,key,a.fixture,a.evidence_dir)
                # do not emit a consumable signed scope before explicit import
                out.pop("recordMAC");out["localInferenceAllowed"]=False;out["status"]="validated-not-imported"
            else:
                require(a.confirm_private_local_use,"explicit private local import confirmation required")
                out=activate(item,qsha,ap,raw,key,a.fixture,a.evidence_dir,a.store)
    print(json.dumps(out,indent=2,ensure_ascii=False,allow_nan=False))
    return 0

if __name__=="__main__":
    try: sys.exit(main())
    except (IntakeError,OSError,UnicodeError,RecursionError,TypeError,KeyError) as exc:
        print("intake rejected:",exc,file=sys.stderr);sys.exit(2)
