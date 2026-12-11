"""Exercise the actual guest creator and Phaser. Provider replies come only from the offline fixture."""
import argparse
import json
import subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', required=True)
args = parser.parse_args()
origin = args.url.rstrip('/')
root = Path(__file__).resolve().parents[1]
if urlparse(origin).hostname not in ('127.0.0.1', 'localhost'):
    raise ValueError('This simulation only runs on loopback.')
with subprocess.Popen(['node', 'scripts/art-provider-double.mjs', '--stdio'], cwd=root,
                      stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as server, sync_playwright() as pw:
    try:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
        ctx = browser.new_context(viewport={'width':390, 'height':844}, has_touch=True, is_mobile=True, service_workers='block')
        actions, errors, plans = [], [], []
        def intercept(r):
            address = r.request.url
            if address == origin+'/api/art':
                body = r.request.post_data_json
                actions.append(body['action'])
                if body['action']=='plan':plans.append(body)
                server.stdin.write(json.dumps(body)+'\n')
                server.stdin.flush()
                result = json.loads(server.stdout.readline())
                r.fulfill(status=result['status'], json=result['response'])
            elif (address.startswith(origin+'/') and '/api/' not in address) or address.startswith(('blob:', 'data:')):
                r.continue_()
            else:
                r.abort()
        ctx.route('**/*', intercept)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        ready = """()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
        if(!s?.player?.body || !s.gameConfig.assetMeta?.advancedWorld || window.__GAME_IS_TRANSITIONING)return false;
        window.s=s;return true}"""
        def create(mode, prompt):
            page.goto(origin+'/create?profile=advanced')
            btn = page.locator('.mode-bubble.playable').filter(has_text=mode).first
            if btn.get_attribute('aria-pressed')!='true':
                btn.click()
            page.locator('textarea,input[placeholder]').filter(visible=True).first.fill(prompt)
            page.get_by_role('button',name='Generate',exact=True).click()
            try:
                page.wait_for_function(ready, timeout=35000)
            except Exception:
                print(page.locator('body').inner_text()[-1500:], errors, actions, flush=True)
                raise
            return page.evaluate("""()=>{const c=s.gameConfig;return {mode:c.gameType,route:c.assetMeta.run.tier,
              slots:Object.fromEntries(Object.entries(c.assetMeta.slots).map(([k,v])=>[k,v.id])),
              calls:c.assetMeta.cost.calls.length, world:c.assetMeta.advancedWorld.brief.environment,
              texture:s.player.texture.key, quick:c.quickStartWorld}}""")
        library = create('Action Quest', 'Forest with spiders')
        assert library['route']=='library' and not actions and library['calls']==0, library
        source = 'A glass observatory beneath a bioluminescent sea'
        for label, mode in [('Action Quest','platformer'), ('Shooter Arena','shooter'), ('Runner','runner')]:
            row=create(label, source)
            assert row['mode']==mode and row['route']=='hybrid' and row['world']=='Pelagic observatory',row
            assert row['slots']['background_far'].startswith('generated-') and row['texture']=='dyn_player' and row['quick'] is None,row
            print('SIMULATED',label,row['calls'],'provider steps;',len(row['slots']),'active art slots',flush=True)
        count = len(actions)
        hit = create('Action Quest', source)
        assert hit['route']=='exact' and len(actions)==count and hit['calls']==0, (hit,actions)
        page.get_by_role('button',name='Quick Edit',exact=True).click()
        edit = page.get_by_role('dialog',name='Quick edit')
        edit.get_by_role('textbox').fill('Replace my hero with a clockwork heron and give me 6 hearts and make it night')
        edit.get_by_role('button',name='Apply',exact=True).click()
        page.wait_for_function("""()=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
          if(sc?.gameConfig.assetMeta?.slots.player.subject!=='clockwork heron' || !sc.player?.body)return false;window.s=sc;return true}""",timeout=30000)
        assert actions[count:]==['plan','render'],actions[count:]
        assert plans[-1]['missing']==[{'role':'edit','subject':'Replace my hero with a clockwork heron'}],plans[-1]['missing']
        assert page.evaluate("s.gameConfig.playerHearts===6 && s.combatHealth.max===6 && s.gameConfig.quickLighting==='night' && s.gameConfig.gameType==='platformer'")

        assert page.evaluate('s.gameConfig.assetMeta.slots.background_far.id')==hit['slots']['background_far']
        assert not errors,errors
        print('SIMULATED exact replay: zero calls; Quick Edit: hero replaced, six hearts and night active, scenery retained; no JavaScript errors.',flush=True)
        browser.close()
    finally:
        server.stdin.close()
