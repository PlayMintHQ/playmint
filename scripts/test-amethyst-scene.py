"""Verify the published scene and its creator/Quick Edit routes with no provider traffic."""
import argparse
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',required=True,type=Path)
args=parser.parse_args()
origin=args.url.rstrip('/')
assert urlparse(origin).hostname in ('localhost','127.0.0.1')
args.out.mkdir(parents=True,exist_ok=True)
ready="""world=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
    if(s?.gameConfig.assetMeta?.advancedWorld?.brief.environment===world && s.player?.body?.blocked.down &&
       s.gameModeManager.activeMode?.enemies?.getChildren().length && !s.cameras.main.fadeEffect.isRunning){
       window.sampleScene=s;return true}return false}"""

def verify(page,world,platform='amethyst-ledge'):
    page.wait_for_function(ready,arg=world,timeout=30000)
    if world!='amethyst':return
    state=page.evaluate("""()=>{const s=sampleScene, m=s.gameModeManager.activeMode;
        const slots=Object.fromEntries(Object.entries(s.gameConfig.assetMeta.slots).map(([k,v])=>[k,v.id]));
        return {slots,mode:s.gameConfig.gameType,middle:s.textures.exists('dyn_bg_mid'),layers:s.bgLayers.length,
          player:s.player.texture.key,enemy:m.enemies.getChildren()[0].texture.key,
          exit:s.children.list.some(o=>o.list?.some(c=>c.texture?.key==='exit_exit')),
          solid:m.platforms.getChildren().every(p=>p.displayTexture.key==='dyn_platform' && p.body.width>0),
          floor:s.floor.body.width,poses:s.textures.get('dyn_player').frameTotal}}""")
    ids=state['slots']
    assert [ids[k] for k in ('player','enemy','platform','background_far','background_near','exit_exit')]==[
        'knight-amethyst-side','spider-amethyst-side',platform,'amethyst-sky','amethyst-near','amethyst-exit'],ids
    assert state['mode']=='platformer' and state['layers']==2 and not state['middle'],state
    assert state['exit'] and state['solid'] and state['floor']>0 and state['poses']>=26,state
    assert state['player']=='dyn_player' and state['enemy']=='dyn_enemy',state

with sync_playwright() as pw, pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
    for label,w,h in [('portrait',390,800),('landscape',844,390)]:
        ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block')
        errors=[]; providers=[]
        def intercept(r):
            u=urlparse(r.request.url)
            if u.path.startswith(('/api/art','/__local-art-brief')):providers.append(u.path)
            if r.request.url.startswith(origin+'/') and not u.path.startswith(('/api/','/__local-art-brief')) or u.scheme in ('data','blob'):r.continue_()
            else:r.abort()
        ctx.route('**/*',intercept)
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(origin+'/comparisons/gemini-preview/play.html')
        page.get_by_role('button',name='Jouer',exact=True).tap()
        verify(page,'amethyst')
        page.screenshot(path=str(args.out/(label+'.jpg')),quality=88)
        if label=='portrait':
            page.keyboard.down('ArrowRight')
            try:page.wait_for_function('sampleScene.player.x>285',timeout=8000)
            finally:page.keyboard.up('ArrowRight')
            page.screenshot(path=str(args.out/'encounter.jpg'),quality=88)
            page.keyboard.press('Space')
            page.wait_for_function('!sampleScene.player.body.blocked.down')
            page.keyboard.press('f')
            page.wait_for_function('sampleScene.gameModeManager.activeMode.projectiles.getLength()>0')
            page.keyboard.press('e')
            page.wait_for_function('sampleScene.gameModeManager.activeMode.meleeAttacks.getLength()>0')
            page.get_by_role('button',name='Rejouer').tap()
            verify(page,'amethyst')
            for prompt,world in [('Forêt d’améthyste sous la lune turquoise avec des araignées','amethyst'),('Forest with spiders','forest')]:
                page.goto(origin+'/?profile=advanced')
                btn=page.locator('.mode-bubble.playable').filter(has_text='Action Quest')
                if btn.get_attribute('aria-pressed')!='true':btn.tap()
                page.get_by_role('textbox',name='Describe your game').fill(prompt)
                page.get_by_role('button',name='Generate',exact=True).tap()
                verify(page,world)
            page.get_by_role('button',name='Quick Edit',exact=True).tap()
            dialog=page.get_by_role('dialog',name='Quick edit')
            dialog.get_by_role('textbox').fill('Change this into an amethyst forest with spiders and icy platforms')
            dialog.get_by_role('button',name='Apply',exact=True).tap()
            dialog.wait_for(state='hidden')
            verify(page,'amethyst',platform='ice-ledge')
        assert not providers and not errors,(providers,errors)
        ctx.close()
        print(label,'passed',flush=True)
