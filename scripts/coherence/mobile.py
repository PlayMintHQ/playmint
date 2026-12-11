"""Submit the preselected cases through the guest creator or live Quick Edit dialog."""
import argparse, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from corpus import cases
from score import grade

parser=argparse.ArgumentParser()
parser.add_argument('out',type=Path)
parser.add_argument('--check',action='store_true',help='Exit nonzero if any guest journey fails')
suites=parser.add_mutually_exclusive_group()
suites.add_argument('--open-worlds',action='store_true')
suites.add_argument('--regional-cities',action='store_true')
suites.add_argument('--starships',action='store_true')
parser.add_argument('--case-id',action='append',help='Run only the listed case IDs')
parser.add_argument('--url',default='http://127.0.0.1:4262')
args=parser.parse_args()
if args.open_worlds:
    from open_worlds import cases
if args.regional_cities:
    from regional_cities import cases
if args.starships:
    from starships import cases
if args.case_id:
    assert set(args.case_id)<={c['id'] for c in cases}
    cases=[c for c in cases if c['id'] in args.case_id]
assert urlparse(args.url).hostname in ('localhost','127.0.0.1')
labels={'platformer':'Action Quest','runner':'Runner','shooter':'Shooter Arena'}
observe="""()=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
if(sc?.player?.body && !window.__GAME_IS_TRANSITIONING && sc.gameConfig.assetMeta?.advancedWorld){
 window.qaScene=sc;return {state:'applied'};}
const msg=document.querySelector('.pm-art-issue')?.textContent || document.querySelector('.pm-toast')?.textContent;
if(msg && /missing compatible art|not supported yet/i.test(msg))return {state:'blocked',reason:msg};return false;}"""
read="""()=>{const s=qaScene,g=s.gameConfig,a=g.assetMeta,b=a.advancedWorld.brief;
if(!s.player.texture?.source?.[0]?.width || g.quickStartWorld || a.cost?.calls?.length)throw Error('Missing player texture, substituted world or provider call');
const slots=Object.fromEntries(Object.entries(a.slots).map(([k,v])=>[k,v.id]));
return {...Object.fromEntries(Object.entries(g).filter(([,v])=>['number','string','boolean'].includes(typeof v))),
...slots,world:b.environment,player:g.quickPlayer||b.player,enemy:g.quickEnemy||b.enemy,collectible:b.collectible,atmosphere:b.atmosphere,
playerSheet:g.quickPlayer?s.player.texture.key.replace(/^edit-/,''):slots.player,
enemySheet:g.quickEnemy?s.gameModeManager.activeMode?.enemies?.getChildren()?.find(e=>e.active)?.texture?.key?.replace(/^edit-/,''):slots.enemy};}"""
args.out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw, pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser, (args.out/'mobile.jsonl').open('w') as stream:
    failures=0
    for c in (c for c in cases if c['ui']):
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        calls=[]; errors=[]
        def intercept(route):
            u=urlparse(route.request.url)
            if u.path.startswith(('/api/','/__local-art-brief')):calls.append(u.path)
            if u.scheme in ('data','blob') or route.request.url.startswith(args.url+'/') and not u.path.startswith(('/api/','/__local-art-brief')):route.continue_()
            else:route.abort()
        ctx.route('**/*',intercept)
        page=ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(12000)
        try:
            entry=c.get('entry','/create')
            page.goto(args.url+entry+'?profile=advanced')
            btn=page.locator('.mode-bubble.playable').filter(has_text=labels[c['mode']]).first
            if btn.get_attribute('aria-pressed')!='true':btn.tap()
            prompt=c['prompt'] if c['kind']=='create' else 'Forest with spiders'
            box=page.get_by_role('textbox',name='Describe your game')
            box.fill(prompt)
            page.get_by_role('button',name='Generate',exact=True).tap()
            result=page.wait_for_function(observe,timeout=24000).json_value()
            if c['kind']=='edit':
                assert result['state']=='applied','Could not launch reference encounter'
                initial=page.evaluate(read)
                page.get_by_role('button',name='Quick Edit',exact=True).tap()
                dialog=page.get_by_role('dialog',name='Quick edit')
                dialog.get_by_role('textbox').fill(c['prompt'])
                dialog.get_by_role('button',name='Apply',exact=True).tap()
                page.wait_for_function("""()=>document.querySelector('[role=dialog] [role=alert]') ||
                    !document.querySelector('[role=dialog]')""")
                if dialog.is_visible():
                    reason=dialog.get_by_role('alert').inner_text()
                    result=dict(state='blocked',reason=reason)
                    after=page.evaluate(read)
                    assert all(initial.get(k)==after.get(k) for k in ('world','player','enemy','quickLighting','playerHearts'))
                else:
                    page.wait_for_function(observe)
            if result['state']=='applied':
                result['fields']=page.evaluate(read)
                if args.regional_cities or args.starships:
                    page.wait_for_function("qaScene.player.active && !qaScene.cameras.main.fadeEffect.isRunning")
                    if c['mode']=='shooter':
                        assert page.evaluate("qaScene.arenaFloor?.texture?.key==='dyn_bg_far' && qaScene.gameModeManager.activeMode.cover.getChildren().every(o=>o.texture.key==='dyn_cover')"), 'The scene did not bind the authored arena floor and cover'
                assert result['fields']['gameType']==c['mode'], 'Selected mode changed'
                assert result['fields']['sourcePrompt']==c['expected'].get('sourcePrompt',prompt), result['fields']['sourcePrompt']
                if c.get('replay'):
                    page.goto(args.url+'/create?profile=advanced')
                    if btn.get_attribute('aria-pressed')!='true':btn.tap()
                    box.fill(prompt)
                    page.get_by_role('button',name='Generate',exact=True).tap()
                    assert page.wait_for_function(observe).json_value()['state']=='applied'
                    assert page.evaluate("qaScene.gameConfig.assetMeta.run.tier")== 'exact', 'Expected persisted exact cache hit'
                    assert grade(c,dict(state='applied',fields=page.evaluate(read)))==''
                    page.wait_for_function("!qaScene.cameras.main.fadeEffect.isRunning")
            elif c['kind']=='create':assert box.input_value()==prompt and not page.locator('canvas').count()
            assert not errors and not calls,(errors,calls)
            issue=grade(c,result)
        except Exception as e:
            issue=(str(e) or type(e).__name__)[:250]
            result=dict(state='error',reason=issue)
        failures+=bool(issue)
        page.screenshot(path=str(args.out/(c['id']+'.jpg')),quality=72,timeout=12000)
        stream.write(json.dumps(dict(id=c['id'],state=result['state'],issue=issue,reason=result.get('reason','')),ensure_ascii=False)+'\n')
        stream.flush();ctx.close()

print(f'{sum(c["ui"] for c in cases)} mobile journeys; {failures} mismatches')
if args.check and failures:raise SystemExit(1)
