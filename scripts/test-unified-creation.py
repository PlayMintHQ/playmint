"""Generate new prompts through the guest creator, including a partial cache hit and an exact repeat."""
import argparse,json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',required=True,type=Path)
parser.add_argument('--mode',choices=['platformer','runner','shooter'])
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
origin=args.url.rstrip('/')
labels={'platformer':'Action Quest','runner':'Runner','shooter':'Shooter Arena'}
cases=[
 ('platformer','A knight explores verdant ruins with icy platforms, pine trees, a stone gate and skeletal mages at night','ruins','knight-side','skeletal-mage-side','ice-ledge'),
 ('platformer','A knight explores verdant ruins with lava platforms, pine trees, a stone gate and skeletal mages at night','ruins','knight-side','skeletal-mage-side','lava-ledge'),
 ('platformer','A knight explores verdant ruins with icy platforms, pine trees, a stone gate and skeletal mages at night','ruins','knight-side','skeletal-mage-side','ice-ledge'),
 ('runner','Un astronaute traverse une ville futuriste avec des ninjas et des cristaux','neoncity','astronaut-side','ninja-side','neoncity-platform'),
 ('shooter','Ruines antiques avec des robots et des cristaux','ruins','ranger-top','robot-top','ruins-cover'),
 ('platformer','A knight in a dungeon with skeletal rogues and crystals','dungeon','knight-side','skeletal-rogue-side','dungeon-platform'),
 ('runner','Frozen forest with robots at night','frostwood','knight-side','robot-side','ice-ledge'),
]
with sync_playwright() as pw:
    with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        errors,providers,results=[],[],[]
        def route(r):
            u=urlparse(r.request.url)
            if u.path.startswith('/api/'):providers.append(u.path)
            if (r.request.url.startswith(origin+'/') and not u.path.startswith('/api/')) or u.scheme in ('blob','data'):r.continue_()
            else:r.abort()
        ctx.route('**/*',route)
        page=ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        def create(mode,prompt):
            page.goto(origin+'/create?profile=advanced')
            mode_btn=page.locator('.mode-bubble.playable').filter(has_text=labels[mode]).first
            if mode_btn.get_attribute('aria-pressed')!='true':mode_btn.click()
            assert page.locator('.pm-visual-profile').filter(has_text='Advanced').get_attribute('aria-pressed')=='true'
            page.locator('textarea,input[placeholder]').filter(visible=True).first.fill(prompt)
            page.get_by_role('button',name='Generate',exact=True).click()
        for i,(mode,prompt,world,hero,enemy,terrain) in enumerate(cases):
            if args.mode and args.mode!=mode:continue
            create(mode,prompt)
            try:
                page.wait_for_function("""()=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
                  if(!sc?.player?.body || !sc.gameConfig.assetMeta?.advancedWorld || window.__GAME_IS_TRANSITIONING)return false;
                  window.s=sc;return true}""",timeout=20000)
            except Exception:
                print(page.locator('body').inner_text()[-1800:],flush=True);raise
            row=page.evaluate("""()=>{const g=s.gameConfig,a=g.assetMeta;
                return {mode:g.gameType,prompt:g.sourcePrompt,world:a.advancedWorld.brief.environment,
                slots:Object.fromEntries(Object.entries(a.slots).map(([k,v])=>[k,v.id])),
                route:a.run.tier,sources:a.advancedWorld.sources,calls:a.cost.calls.length,usd:a.cost.estUsd,
                ms:a.run.elapsedMs,quick:g.quickStartWorld,player:s.player.texture.key}}""")
            assert (row['mode'],row['prompt'],row['world'],row['slots']['player'],row['slots']['enemy'])==(mode,prompt,world,hero,enemy),row
            assert row['slots'].get('platform',row['slots'].get('cover'))==terrain and row['quick'] is None and not row['calls'] and not row['usd'] and row['player']=='dyn_player',row
            if i<3:
                assert row['slots']['exit_exit']=='stone-gate' and row['slots']['scenery_pine_tree']=='pine-tree',row
                assert page.evaluate("s.bgLayers.some(l=>l.list?.some(o=>o.texture?.key==='scenery_pine_tree'))")
                if i==0:
                    page.evaluate("()=>{const m=s.gameModeManager.activeMode;for(const e of [...m.enemies.getChildren()])while(e.active && e.health>0)m.damageEnemy(e)}")
                    page.wait_for_function("s.gameModeManager.activeMode.exitMarker?.list.some(o=>o.texture?.key==='exit_exit')")
            if mode=='shooter':
                assert page.evaluate("s.arenaFloor.displayTexture?.key==='dyn_bg_far' && s.arenaFloor.type==='TileSprite' && s.gameModeManager.activeMode.cover.getChildren().every(o=>o.texture.key==='dyn_cover')")
            if i==1:assert row['route']=='library' and row['sources']['cache']>=6,row
            if i==2:assert row['route']=='exact',row
            if i in (0,3,4,5):page.screenshot(path=str(args.out/(world+'-'+mode+'.jpg')),quality=84)
            results.append(row)
            print(json.dumps(row),flush=True)
        create('platformer','A knight in a dungeon with invisible flying pianos')
        page.get_by_text('Missing compatible art',exact=False).first.wait_for()
        assert 'pianos' in page.locator('body').inner_text()
        assert not page.evaluate("window.__PHASER_GAME?.scene.getScene('GameManagerScene')?.player?.active ?? false")
        assert not providers and not errors,(providers,errors)
        (args.out/'results.json').write_text(json.dumps(results,indent=2))
