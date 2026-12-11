"""Mobile guest creation with the real renderer and a loopback-only fake Gemini API."""
import argparse
import json
import subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--captures',type=Path)
opts=parser.parse_args()
origin=opts.url.rstrip('/')
assert urlparse(origin).hostname in ['localhost','127.0.0.1']
if opts.captures:opts.captures.mkdir(parents=True,exist_ok=True)
modes={'platformer':'Action Quest','runner':'Runner','shooter':'Shooter Arena'}
styles={'pixel':'Pixel Art','illustrated':'Illustrated','cinematic':'Cinematic'}
prompt='A glass observatory beneath a bioluminescent sea'
ready="""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
  if(!s?.player?.body || !s.gameConfig.assetMeta?.advancedWorld || window.__GAME_IS_TRANSITIONING)return false;
  window.s=s;return true}"""
with subprocess.Popen(['node','scripts/art-provider-double.mjs','--stdio','--gemini'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as server,sync_playwright() as pw:
    with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-webgl']) as browser:
        ctx=browser.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True,service_workers='block')
        actions=[];errors=[];legacy=[];block=False
        def intercept(route):
            url=route.request.url
            if any(path in url for path in ['/assets/themes/','/assets/advanced/','/assets/bosses/','/assets/atlas/','/comparisons/gemini-preview/library/']):
                legacy.append(url);route.abort();return
            if url==origin+'/api/art':
                body=route.request.post_data_json;actions.append(body)
                if block:
                    route.fulfill(status=403,json={'error':'Preview budget reached','code':'art_reservation_denied'});return
                server.stdin.write(json.dumps(body)+'\n');server.stdin.flush()
                reply=json.loads(server.stdout.readline())
                route.fulfill(status=reply['status'],json=reply['response'])
            elif url.startswith(origin+'/') and '/api/' not in url or url.startswith(('blob:','data:')):route.continue_()
            else:route.abort()
        ctx.route('**/*',intercept)
        page=ctx.new_page();logs=[]
        page.on('console',lambda msg:logs.append(msg.text) if len(msg.text)<800 else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        def create(mode,family,text,button='Generate'):
            begin=len(actions)
            page.goto(origin+'/create')
            btn=page.locator('.mode-bubble.playable').filter(has_text=modes[mode])
            if btn.get_attribute('aria-pressed')!='true':btn.click()
            page.locator('.pm-visual-profile').filter(has_text=styles[family]).click()
            page.get_by_role('textbox',name='Describe your game').fill(text)
            page.get_by_role('button',name=button,exact=True).click()
            try:page.wait_for_function(ready,timeout=45000)
            except Exception:
                print(mode,family,text,page.locator('body').inner_text(),actions[begin:][:1],logs[-25:],errors,flush=True);raise
            result=page.evaluate("""()=>{const c=s.gameConfig,m=c.assetMeta;return {mode:c.gameType,family:c.artFamily,metadata:m.artFamily,
              prompt:c.sourcePrompt,player:s.player.texture.key,route:m.run.tier,ids:Object.fromEntries(Object.entries(m.slots).map(([k,v])=>[k,v.id])),
              footprint:s.player.body.width,frameInWorld:s.player.displayHeight,
              ground:s.arenaGroundSource,cost:m.cost.estUsd}}""")
            assert (result['mode'],result['family'],result['metadata'],result['player'])==(mode,family,family,'dyn_player'),result
            # The fixture occupies about 80% of its cell. Character size follows
            # the world grid regardless of how far out the arena camera zooms.
            assert 75 <= result['frameInWorld'] <= 110,result
            assert 0 < result['footprint'] < result['frameInWorld'],result
            assert not text or result['prompt']==text,result
            if mode=='shooter':assert result['ground']=='plate',result
            return result,actions[begin:]
        def check_motion(mode):
            if mode=='runner':
                before=page.evaluate('s.floor.tilePositionX')
                page.wait_for_function('previous=>Math.abs(s.floor.tilePositionX-previous)>3',arg=before,timeout=5000)
                return
            x=page.evaluate('s.player.x')
            page.keyboard.down('ArrowRight')
            try:page.wait_for_function('previous=>s.player.x>previous+3',arg=x,timeout=5000)
            finally:page.keyboard.up('ArrowRight')
        # First click on a fresh browser, before this visitor has created any game.
        samurai='Samurai in modern city with monsters'
        for family in styles:
            for text in [samurai,'']:
                begin=len(actions);page.goto(origin+'/create')
                btn=page.locator('.mode-bubble.playable').filter(has_text='Action Quest')
                if btn.get_attribute('aria-pressed')!='true':btn.click()
                page.locator('.pm-visual-profile').filter(has_text=styles[family]).click()
                box=page.get_by_role('textbox',name='Describe your game');box.fill(text)
                page.get_by_role('button',name='Quick Start',exact=True).click()
                page.get_by_text('No completed Gemini game is cached',exact=False).first.wait_for(timeout=15000)
                assert box.input_value()==text
                assert len(actions[begin:])==1 and actions[begin]['cacheOnly'] is True
                assert actions[begin]['mode']=='platformer' and actions[begin].get('artFamily','pixel')==family
        print('COLD QUICK START: six cache misses, zero budget requests, prompt preserved',flush=True)
        for family in styles:
            for mode in modes:
                out,act=create(mode,family,'')
                assert act and act[0]['action']=='plan' and all(v is None for v in act[0]['slots'].values()),act[:1]
                assert all(v.startswith('generated-') for v in out['ids'].values()),out
                warm,hits=create(mode,family,'','Quick Start')
                assert not hits and warm['ids']==out['ids'] and warm['cost']==0
                check_motion(mode)
                if opts.captures:page.screenshot(path=str(opts.captures/f'{mode}-{family}.jpg'))
                print('EMPTY GEMINI SIMULATION + EXACT REPLAY',mode,family,flush=True)
        for family in styles:
            for mode in modes:
                out,act=create(mode,family,prompt)
                assert act and act[0]['prompt']==prompt and act[0].get('artFamily','pixel')==family and act[0]['mode']==mode
                assert out['ids']['background_far'].startswith('generated-') and out['route']=='hybrid'
                replay,act=create(mode,family,prompt)
                assert not act and replay['route']=='exact' and replay['ids']==out['ids']
                print('SIMULATED + EXACT REPLAY',mode,family,flush=True)
            page.get_by_role('button',name='Quick Edit',exact=True).click()
            modal=page.get_by_role('dialog',name='Quick edit')
            modal.get_by_role('textbox').fill('Replace my hero with a clockwork heron and give me 6 hearts')
            begin=len(actions);modal.get_by_role('button',name='Apply',exact=True).click()
            page.wait_for_function("""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
              return s?.player?.body && s.gameConfig.assetMeta?.slots.player.subject==='clockwork heron' && s.gameConfig.playerHearts===6}""",timeout=45000)
            assert actions[begin]['action']=='plan' and actions[begin].get('artFamily','pixel')==family
            assert page.evaluate("window.__PHASER_GAME.scene.getScene('GameManagerScene').gameConfig.assetMeta.slots.background_far.id")==out['ids']['background_far']
            print('QUICK EDIT',family,flush=True)
        block=True
        page.goto(origin+'/create')
        text='A stained glass city on a moving iceberg'
        page.get_by_role('textbox',name='Describe your game').fill(text)
        page.get_by_role('button',name='Generate',exact=True).click()
        page.get_by_text('Preview budget reached',exact=False).first.wait_for(timeout=15000)
        assert page.get_by_role('textbox',name='Describe your game').input_value()==text
        assert not legacy,legacy
        assert not errors,errors
        print('BUDGET STOP retains prompt; no legacy gameplay asset requests',flush=True)
