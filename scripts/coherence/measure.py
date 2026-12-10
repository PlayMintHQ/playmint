"""Measure the fixed corpus in a real browser, independently of the expected output."""
import argparse, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from corpus import cases
parser=argparse.ArgumentParser()
parser.add_argument('out',type=Path)
parser.add_argument('--url',default='http://127.0.0.1:4274')
args=parser.parse_args()
assert urlparse(args.url).hostname in ('127.0.0.1','localhost')
exercise=Path(__file__).with_name('exercise.js').read_text()
def grade(c,r):
    expected=c['expected']
    if expected.get('block'):
        return '' if r['state']=='blocked' else 'Expected the whole unsupported request to be blocked'
    if r['state']!='applied':return r.get('reason') or r['state']
    f=r['fields']
    checks=dict(expected)
    if c['kind']=='edit':checks.setdefault('world','forest')
    for k in ('player','enemy'):
        if species:=expected.get(k):
            view='top' if c['mode']=='shooter' else 'side'
            world=checks['world']
            if species=='robot' and world=='rooftop':sheet='rooftop-player' if k=='player' else 'rooftop-robot'
            elif species=='robot' and world in ('forest','ice','lava','space','sahel'):sheet=f'robot-{world}-{view}'
            else:sheet=('cyborg-scout' if species=='cyborg' and k=='player' else species)+'-'+view
            checks[k+'Sheet']=sheet
    return ', '.join(f'{k}: expected {v}, got {f.get(k)}' for k,v in checks.items() if f.get(k)!=v)
with sync_playwright() as pw:
    with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']) as browser:
        ctx=browser.new_context(service_workers='block')
        calls=[]
        def intercept(route):
            u=urlparse(route.request.url)
            if u.path.startswith(('/api/','/__local-art-brief')):calls.append(u.path)
            if u.scheme in ('data','blob') or route.request.url.startswith(args.url+'/') and not u.path.startswith(('/api/','/__local-art-brief')): route.continue_()
            else:route.abort()
        ctx.route('**/*',intercept)
        p=ctx.new_page()
        p.goto(args.url+'/favicon.ico')
        with args.out.open('w') as stream:
            for i in range(0,len(cases),40):
                batch=cases[i:i+40]
                rows=p.evaluate(exercise,[{k:c[k] for k in ('id','prompt','mode','kind')} for c in batch])
                for c,r in zip(batch,rows,strict=True):
                    assert c['id']==r['id']
                    issue=grade(c,r)
                    fields=r.get('fields',{})
                    actual={k:fields[k] for k in (*c['expected'],'world','playerSheet','enemySheet') if k in fields}
                    stream.write(json.dumps({**c,'actual':actual,'state':r['state'],'issue':issue,
                                'reason':r.get('reason',''),'ms':r['ms']},ensure_ascii=False)+'\n')
        assert not calls,calls
