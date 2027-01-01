"""Render a self-contained private diagnostic dashboard from byte-verified archive evidence."""
import argparse, html, json, hashlib, re
from pathlib import Path
from evidence import ROOT, VerifiedArchives, aggregate, load_json, dump, require, Invalid, sha

STYLE="""
:root{color-scheme:light;--bg:#f4f6fa;--card:#fff;--ink:#172338;--sub:#59677b;--blue:#2d5ba8;--line:#e2e7f0;--bad:#8e3930;--pale:#fcf2ef;--good:#1f614c}
*{box-sizing:border-box}body{margin:0;font:15px/1.58 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:var(--bg);color:var(--ink)}
header{background:#183458;color:white;padding:3rem max(1.2rem,calc((100vw - 1080px)/2)) 2rem}
header small{font-size:12px;text-transform:uppercase;letter-spacing:.19em;color:#c5d7f4;font-weight:700}h1{font-size:clamp(2rem,5vw,3.1rem);margin:.2rem 0 .5rem;line-height:1.18;letter-spacing:-.045em}header p{max-width:760px;color:#dce9fd;margin:0}
main{max-width:1080px;margin:0 auto;padding:1.2rem}.banner{padding:1.2rem;border:1px solid #e6c5bc;border-left:5px solid var(--bad);border-radius:11px;background:var(--pale);margin-bottom:1.6rem}
.banner strong{color:var(--bad);font-size:16px}.banner p{margin:.35rem 0 0}
nav{display:flex;flex-wrap:wrap;gap:.7rem 1.2rem;margin:1.6rem 0}nav a{color:var(--blue);font-weight:650;text-decoration:none;border-bottom:1px solid transparent}nav a:hover,nav a:focus{border-color:currentColor}
section{background:var(--card);border:1px solid var(--line);border-radius:15px;padding:1.5rem;margin-bottom:1rem}
h2{margin:0 0 .35rem;font-size:1.4rem;letter-spacing:-.02em}h3{font-size:1.05rem;margin:1.1rem 0 .5rem}.muted{color:var(--sub)}p{margin:.4rem 0 1rem}.small{font-size:13px;color:var(--sub)}.mono{font:12.5px/1.7 ui-monospace,monospace;overflow-wrap:anywhere}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem;margin:1rem 0}.kpi{background:#f7f9fc;border:1px solid var(--line);border-radius:12px;padding:1rem}.number{font-size:clamp(1.6rem,3vw,2.1rem);font-weight:700;line-height:1.1;letter-spacing:-.05em}.label{font-weight:650;margin-top:.55rem}.kpi p{font-size:12px;margin:.2rem 0 0;color:var(--sub)}
.badge{display:inline-block;font-size:12px;font-weight:650;padding:.2rem .55rem;border-radius:24px;background:var(--pale);color:var(--bad)}.tablewrap{overflow-x:auto}table{width:100%;border-collapse:collapse;min-width:480px}th,td{text-align:left;padding:.75rem .6rem;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:12px;color:var(--sub);text-transform:uppercase;letter-spacing:.055em;background:#f7f9fc}td strong{font-weight:650}.meter{background:#e8eef7;border-radius:8px;height:9px;min-width:95px;margin:.4rem 0}.fill{display:block;background:#5b7fbb;height:100%;border-radius:8px}.note{padding:.8rem 1rem;border-radius:10px;background:#f7f9fc;border:1px solid var(--line);margin:.75rem 0;color:var(--sub)}ul{padding-left:1.3rem;margin:.55rem 0}li{margin:.4rem 0}details{margin:.6rem 0;padding:.6rem 0;border-bottom:1px solid var(--line)}summary{cursor:pointer;font-weight:650;color:var(--blue)}footer{text-align:center;color:var(--sub);font-size:12px;padding:1rem 0 2rem}a:focus-visible,summary:focus-visible{outline:3px solid #7fa9f2;outline-offset:4px}
@media(max-width:800px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}section{padding:1.1rem}}
@media(max-width:450px){main{padding:.75rem}.cards{gap:.5rem}.kpi{padding:.75rem}.number{font-size:1.65rem}header{padding:1.75rem 1rem}}
@media print{body{background:white;font-size:12pt}header{background:white;color:#172338;padding:0 1rem}header small,header p{color:#59677b}nav{display:none}section{break-inside:avoid}table{min-width:0}.banner{break-inside:avoid}}
"""
def esc(v): return html.escape(str(v),quote=True)
def cards(items):
    return '<div class="cards">'+''.join('<article class="kpi"><div class="number">'+esc(v)+'</div><div class="label">'+esc(label)+'</div><p>'+esc(note)+'</p></article>' for v,label,note in items)+'</div>'
def table(head,rows):
    return '<div class="tablewrap"><table><thead><tr>'+''.join('<th scope="col">'+esc(c)+'</th>' for c in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+v+'</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></div>'
def section(id,title,body):return '<section id="'+esc(id)+'"><h2>'+esc(title)+'</h2>'+body+'</section>'
def ratio(n,d):return f'{n}/{d}'
def metricrow(m):
    return [esc(m['lane']),esc(ratio(m['hit_at_5'],m['queries']))+f'<div class="meter" aria-hidden="true"><span class="fill" style="width:{100*m["hit_at_5"]/m["queries"]:.2f}%"></span></div>',esc(ratio(m['candidate_anchors_in_top_5'],m['candidate_anchor_occurrences']))]
def dashboard(s,future=None):
    require(s['rankable'] is False and s['semantic_scores'] is None and s['review']['approved_gold']==0 and all(v is False for v in s['release'].values()),"release/score escalation in dashboard input")
    q=s['review'];r=s['retrieval'];g=s['generation'];scope=s['scope'];sw=s['software']
    b='<div class="banner"><strong>Not ready for benchmark ranking or production.</strong><p>These are private engineering diagnostics and local operator evidence. Zero accepted independent gold answers. Source-level permission does not establish correct interpretation.</p></div>'
    b+='<nav aria-label="Sections">'+''.join(f'<a href="#{i}">{label}</a>' for i,label in [('readiness','Readiness'),('retrieval','Retrieval'),('generation','Local generation'),('review','Review'),('checks','Software checks'),('intake','Evidence')])+'</nav>'
    body=cards([(q['draft_questions'],'Draft questions','Review queue, not approved benchmark'),(scope['local_only_editions'],'Exact editions','Private local development only'),(f"{scope['encoded']:,}",'Encoded windows',f"{scope['rejected']} rejected; all rows byte-checked"),(q['approved_gold'],'Independent gold','No verified returned reviews')])
    body+='<ul>'+''.join('<li>'+esc(v)+'</li>' for v in s['blockers'])+'</ul><p class="note">No model scores, provider leaderboard, external transfer, training, paid calls or release.</p>'
    b+=section('readiness','Release gates',body)
    body='<p class="muted">Six visible draft cases × two question-language variants. The same 34 candidate-anchor occurrences are counted per unassisted condition; these are not independently judged relevance.</p>'
    body+=table(['Search condition','First candidate anchor in top 5','Candidate anchor occurrences recovered'],[metricrow(m) for m in r['native_metrics']])
    body+='<h3>Separate assisted condition</h3>'+table(['Condition','First candidate anchor in top 5','Candidate anchor occurrences recovered'],[metricrow(r['assisted_metric'])])
    body+='<p class="note">The supplied Hebrew draft translation is not an autonomous English-query result. Actual dense retrieval did not improve this diagnostic overall. '+esc(r['historical_dense_query_lanes_reproduced'])+' archived dense query lanes were historically reproduced; this intake verifies their saved evidence, not a new encoding run.</p>'
    b+=section('retrieval','Leviathan retrieval diagnostic',body)
    body=cards([(g['historical_local_fictional_calls'],'Actual fictional calls','Real local weights, invented material'),(g['historical_local_torah_attempts'],'Torah attempts','2 visible cases × 2 conditions'),(g['historical_local_torah_quarantined'],'Quarantined outputs','No model quality score'),(g['historical_local_torah_truncated'],'Truncated output','Remaining 3 stopped normally')])
    body+='<p>Model: <strong>'+esc(g['model_label'])+'</strong><br><span class="small mono">Immutable revision '+esc(g['model_revision'])+'</span></p>'
    body+=table(['Case / condition','Finish','Tokens (reported)','Status / reason'],[[esc(a['case'])+'<br><span class="small">'+esc(a['condition'])+'</span>',esc(a['finish']),esc(str(a['input_tokens_reported'])+' in / '+str(a['output_tokens_reported'])+' out'),'<span class="badge">Quarantined</span><ul>'+''.join('<li>'+esc(v)+'</li>' for v in a['quarantine_reasons'])+'</ul>'] for a in g['attempts']])
    body+='<h3>Historical nonexpert QA observations</h3><ul>'+''.join('<li>'+esc(t)+'</li>' for t in g['historical_nonexpert_qa_notes'])+'</ul>'
    body+='<p class="note">The experimental runtime reported token counts; official runtime/tokenizer parity is not verified. Two local oracle runs and two marker-assisted runs remain quarantined. No expert-approved accuracy evaluation or production model inference.</p>'
    if future is not None:
        require(future['rankable'] is False and future['scores'] is None and future['gold_verified']==0,"future receipt escalation")
        body+='<h3>Separate operator receipt journal</h3>'+cards([(future['planned'],'Planned attempts','Fixed predeclared slots'),(future['recorded'],'Recorded slots','Authenticated operator receipts'),(future['missing'],'Missing slots','Retain in denominator'),(future['operator_claimed_executions'],'Claimed executions','Not independent execution proof')])
        body+='<p class="small">'+esc(future['provenance'])+'</p>'+table(['Outcome','Recorded'],[[esc(k),esc(v)] for k,v in future['outcomes'].items()])
    else:
        body+='<h3>Future receipt journal</h3><p class="small">No new operator receipts loaded. The replay plan, local key and journal tools are included separately; nothing has been executed by this dashboard.</p>'
    b+=section('generation','Model execution evidence',body)
    body=cards([(q['draft_claims'],'Draft claims','Not graded'),(q['exact_anchors'],'Exact anchors','Prior structural verification'),(q['scope_holds'],'Prompt-scope holds','Require review'),(q['benchmark_eligible'],'Benchmark eligible','No cases released')])
    body+='<p>Permission for selected exact editions is not permission for all '+esc(q['original_edition_scopes'])+' legacy review-bank edition scopes. Independent review receipts and separately sealed holdout are still missing in this archive evidence.</p>'
    b+=section('review','Human review readiness',body)
    body='<p class="muted">Historical observed pass count: <strong>'+esc(sw['historical_observed_checks'])+'</strong>. These are software checks, not guaranteed unique tests or actual model evaluations.</p>'
    body+=table(['Checkpoint stage','Observed passing checks'],[[esc(v['stage']),esc(v['observed'])] for v in sw['stages']])
    b+=section('checks','Software verification',body)
    body='<p>'+esc(scope['raw_source_reverification'])+'</p>'
    body+='<p>Recomputed cached matrix shape, per-row SHA-256, finite values, unit normalization, exact edition eligibility and rejection rows for '+esc(f"{scope['rows']:,}")+' windows. No raw source or weights included here.</p>'
    body+='<p>Verified '+esc(len(s['provenance']))+' pinned checkpoint archive files, including '+esc(sum(p['crc_members'] for p in s['provenance']))+' CRC-checked members and '+esc(sum(p['member_digests_verified'] for p in s['provenance']))+' internal member digests.</p>'
    body+=''.join('<details><summary>'+esc(p['name'])+'</summary><p class="mono">SHA-256 '+esc(p['sha256'])+'</p><p class="small">'+esc(p['bytes'])+' archive bytes; '+esc(p['crc_members'])+' CRC-checked members; '+esc(p['member_digests_verified'])+' separately checked member digests.</p></details>' for p in s['provenance'])
    body+='<p class="note">Historical reports contain actual model observations, but a matching archive digest does not independently establish correct historical execution, expert review, copyright rights for other editions, or real model accuracy. An operator-signed future receipt is not a rabbinic signature.</p>'
    b+=section('intake','Archive provenance',body)
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>IyunBench · Private diagnostics</title><style>'+STYLE+'</style></head><body><header><small>iyunbench / leviathan · private development</small><h1>Evaluation diagnostics</h1><p>Verified local archive evidence, source scope and review readiness. Snapshot: '+esc(s['as_of'])+'.</p></header><main>'+b+'<footer>IyunBench · diagnostic evidence only · no public ranking</footer></main></body></html>'

def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='command',required=True)
    ingest=sub.add_parser('verify-archives');ingest.add_argument('archive_directory',type=Path);ingest.add_argument('--output-directory',type=Path,required=True)
    render=sub.add_parser('render');render.add_argument('--output',type=Path,required=True)
    for k in ('key','plan','ledger','anchor'):render.add_argument('--'+k,type=Path)
    args=p.parse_args()
    try:
        if args.command=='verify-archives':
            pins=load_json((ROOT/'archive-pins.json').read_bytes())
            with VerifiedArchives(args.archive_directory,pins) as a: s=aggregate(a)
            args.output_directory.mkdir(parents=True,exist_ok=True)
            out=args.output_directory/'historical-evidence.json';dump(s,out)
            (args.output_directory/'baseline.sha256').write_text(sha(out.read_bytes())+'\n')
            (args.output_directory/'IyunBench-Private-Diagnostics.html').write_text(dashboard(s))
            print(json.dumps({'archive_count':len(s['provenance']),'checked_matrix_rows':s['scope']['rows'],'observed_software_checks':s['software']['historical_observed_checks'],'actual_local_torah_attempts':s['generation']['historical_local_torah_attempts'],'gold':0,'rankable':False}))
        else:
            from ledger import load_baseline, private_key, verify_plan, read_summary
            s,h=load_baseline(); summary=None
            if any((args.key,args.plan,args.ledger,args.anchor)):
                require(all((args.key,args.plan,args.ledger)),"key, plan and ledger must be supplied together")
                key=private_key(args.key);plan=verify_plan(key,load_json(args.plan.read_bytes()),s,h)
                anchor=load_json(args.anchor.read_bytes()) if args.anchor else None
                summary=read_summary(args.ledger,key,plan,anchor)
            args.output.write_text(dashboard(s,summary))
    except (Invalid,OSError,ValueError,KeyError) as ex:
        p.exit(2,f"Rejected: {ex}\n")
if __name__=='__main__':main()
