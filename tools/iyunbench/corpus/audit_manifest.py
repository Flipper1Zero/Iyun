"""Independent offline manifest snapshot for private staged corpus. No model authorization."""
import argparse, collections, json, pathlib, sqlite3, hashlib, datetime
from stage_full import validate_plan,verify_payload,canonical,sha,require,summary
ROOT=pathlib.Path(__file__).resolve().parent.parent;R=ROOT/'reports';P=ROOT/'private-full-corpus'
def audit(final=False):
    rows,ih,ch,ph=validate_plan();pin=sha(canonical([ih,ch,ph]))
    db=sqlite3.connect('file:'+str(R/'full-library-staging.sqlite3')+'?mode=ro',uri=True);db.execute('BEGIN')
    records=list(db.execute('SELECT id,item,status,result FROM candidates ORDER BY id'))
    require(len(records)==len(rows),'incomplete ledger')
    require(db.execute("SELECT value FROM meta WHERE key='planPin'").fetchone()[0]==pin,'plan pin mismatch')
    statuses=collections.Counter();reasons=collections.Counter();entries=[];verified_packets=set();origins=[]
    for key,item,status,result in records:
        m=rows[tuple(json.loads(key))];require(item==canonical(m).decode(),'stored manifest changed')
        statuses[status]+=1;r=json.loads(result) if result else None
        data={'titleKey':m['titleKey'],'title':m['title'],'genre':m['genre'],'side':m['side'],'edition':m['edition'],'licenseHint':m['licenseHint'],'sourceURL':m['jsonCandidateUrl'],'status':status,'authorizedForBenchmark':False}
        if status=='staged_unapproved':
            require(r['packet']==r['sha256']+'.json','invalid packet name');f=P/r['packet'];require(f.is_file() and not f.is_symlink(),'missing packet')
            v=verify_payload(f.read_bytes(),m);require(all(r.get(k)==val for k,val in v.items()),'result altered')
            verified_packets.add(r['packet']);data.update(v);data['packet']=r['packet'];data['scope']='private candidate only'
            if v['originDiscrepancy']:origins.append({'title':m['title'],'side':m['side'],'expectedOrigin':m['catalogSource'],'observedOrigin':v['sourceOrigin']})
        elif r:
            reason=r.get('reason') or ('HTTP '+str(r.get('httpStatus')) if r.get('httpStatus') else status);reasons[reason]+=1;data['reason']=reason
        entries.append(data)
    status_summary=summary(db,rows,pin);db.rollback();db.close()
    if final:
        require(statuses['pending']==0 or status_summary.get('stopReason'),'active or resumable work remains; not a final audit')
        actual={p.name for p in P.iterdir() if p.is_file()};require(actual==verified_packets,'orphan files require reconciliation')
    manifest={'kind':'private stage manifest; no semantic, license-purpose or reviewer authorization','checkedAtUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'selectedMetadataCount':len(entries),'statusCounts':dict(statuses),'rejectReasons':dict(reasons),'verifiedPacketCount':len(verified_packets),'retainedBytes':sum(e.get('bytes',0) for e in entries),'nonemptyLeafSegments':sum(e.get('segments',0) for e in entries),'sourceOriginDiscrepancies':origins,'approvedSources':0,'approvedGold':0,'finalAudit':final,'stopReason':status_summary.get('stopReason'),'entries':entries}
    (R/'full-library-private-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print({k:v for k,v in manifest.items() if k not in ('entries','sourceOriginDiscrepancies')});print('origin discrepancies',len(origins))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--final',action='store_true');a=p.parse_args();audit(a.final)
