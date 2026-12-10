"""Generate paired UTF-8 data from the three engine and two mobile measurements."""
import argparse,csv,json
from pathlib import Path
from open_worlds import cases as open_cases
parser=argparse.ArgumentParser()
for name in ('before','first','final','mobile_before','mobile_final','open_before','open_final','out'):
    parser.add_argument(name,type=Path)
args=parser.parse_args()
def rows(path):
    data=[json.loads(line) for line in path.read_text().splitlines()]
    result={r['id']:r for r in data}
    assert len(result)==len(data)
    return result
before,first,final=[rows(p) for p in (args.before,args.first,args.final)]
assert before.keys()==first.keys()==final.keys()
def outcome(row):
    if row['issue']:return row['state']+' / mismatch'
    return row['state']
args.out.mkdir(parents=True,exist_ok=True)
with (args.out/'moteur.csv').open('w',newline='') as stream:
    writer=csv.writer(stream,lineterminator='\n')
    writer.writerow(['id','group','language','mode','kind','prompt','expected','before','after_first_fix','final','before_issue','final_reason','final_observed','final_ms'])
    for i,r in final.items():
        b=before[i]; f=first[i]
        for field in ('id','expected','prompt','mode','kind','reserve'):assert b[field]==r[field]==f[field]
        writer.writerow([i,r['group'],r['lang'],r['mode'],r['kind'],r['prompt'],json.dumps(r['expected'],ensure_ascii=False),outcome(b),
                         outcome(f),outcome(r),b['issue'],r['issue'] or r['reason'],json.dumps(r['actual'],ensure_ascii=False),r['ms']])
with (args.out/'mobile.csv').open('w',newline='') as stream:
    writer=csv.writer(stream,lineterminator='\n')
    writer.writerow(['id','sample','language','mode','kind','prompt','expected','before','final','before_issue','final_reason'])
    for source,bpath,apath,name in [(final,args.mobile_before,args.mobile_final,'stratified'),({c['id']:c for c in open_cases},args.open_before,args.open_final,'independent')]:
        b=rows(bpath);a=rows(apath)
        assert b.keys()==a.keys()=={k for k,r in source.items() if r['ui']}
        for i,r in a.items():
            c=source[i];writer.writerow([i,name,c['lang'],c['mode'],c['kind'],c['prompt'],json.dumps(c['expected'],ensure_ascii=False),
                    outcome(b[i]),outcome(r),b[i]['issue'],r['issue'] or r['reason']])
