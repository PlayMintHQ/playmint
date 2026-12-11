"""Exercise the real local build. Network guard shared with the guest/browser suite."""
import argparse
import base64
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

checks = runpy.run_path(str(Path(__file__).with_name('test-bogdan-browser.py')))
SCENE = checks['SCENE']


def visit(browser, origin, mobile=False):
    ctx = browser.new_context(viewport={'width': 390 if mobile else 1024, 'height': 844 if mobile else 640},
                              device_scale_factor=1, has_touch=mobile, is_mobile=mobile, service_workers='block')
    p, paid, errors = checks['observe_requests'](ctx, origin)
    p.on('response', lambda r: errors.append(r.url) if r.status >= 400 and '/assets/' in r.url else None)
    p.on('console', lambda m: errors.append(m.text) if 'Missing animation' in m.text or 'Texture key not found' in m.text else None)
    p.set_default_timeout(12000)
    p.goto(origin+'/#quest=gue')
    p.wait_for_function(f'{SCENE}?.player?.body.blocked.down && !window.__GAME_IS_TRANSITIONING')
    p.evaluate(f"""() => {{
      window.s={SCENE}; window.m=s.gameModeManager.activeMode; window.bridge=m.fordArt.river;
      window.gems=()=>m.collectibles.getChildren().filter(g=>g.texture.key==='ford_gem');
    }}""")
    assert p.evaluate("gems().length===3 && !m.dragonEncounter && m.enemies.getChildren().every(e=>e.texture.key==='ford_serpent')")
    return ctx, p, paid, errors


def desktop(browser, origin, folder):
    ctx,p,paid,errors=visit(browser,origin)
    if folder:
        folder.mkdir(parents=True,exist_ok=True)
        p.evaluate("""() => {
          window.parts=[]; window.rec=new MediaRecorder(s.game.canvas.captureStream(25),{mimeType:'video/webm;codecs=vp8'});
          rec.ondataavailable=e=>parts.push(e.data); rec.start();
        }""")
    p.keyboard.down('ArrowRight')
    p.wait_for_function("s.player.x>bridge.x-108 && s.player.anims.currentAnim?.key==='ember_run'")
    start_score=p.evaluate('s.score')
    p.keyboard.press('Space')
    p.wait_for_function('s.player.body.velocity.y<0')
    p.wait_for_function('gems().length<3')
    assert p.evaluate('s.score') >= start_score+p.evaluate('s.gameConfig.coinValue ?? 25')
    p.wait_for_function("s.player.x>bridge.x-16 && (s.player.body.blocked.down || s.player.body.touching.down)")
    p.keyboard.press('Space')
    p.wait_for_function('s.player.x>bridge.x+165')
    p.keyboard.press('e')
    p.wait_for_function("s.player.anims.currentAnim?.key==='ember_swing'")
    assert p.evaluate('gems().length<2 && m.fordArt.river.anims.isPlaying')
    p.wait_for_function('s.hasWon')
    p.keyboard.up('ArrowRight')
    if folder:
        data=p.evaluate("""() => new Promise(resolve=>{rec.onstop=()=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(parts));};rec.stop();})""")
        (folder/'crossing.webm').write_bytes(base64.b64decode(data))
    assert not paid and not errors, (paid,errors)
    ctx.close()
    print('Desktop: walked from spawn, jumped for gems, scored, crossed animated ford, swung the sword and reached the finish marker.',flush=True)


def compare(browser, origin, folder):
    ctx,p,paid,errors=visit(browser,origin)
    p.keyboard.down('ArrowRight')
    p.wait_for_function("s.player.x > bridge.x-180 && s.player.anims.currentAnim?.key==='ember_run'")
    p.evaluate('s.scene.pause()')
    p.keyboard.up('ArrowRight')
    geometry="JSON.stringify([s.player.x,s.player.y,s.player.body.width,s.player.body.height,m.platforms.getChildren().map(b=>[b.x,b.y,b.body.top,b.body.bottom]),s.cameras.main.scrollX,s.cameras.main.scrollY,m.moveSpeed,m.jumpForce,s.score,m.pickups.hearts,gems().length])"
    before=p.evaluate(geometry)
    for name,key in [('Gué des brumes','gue'),('Porte des braises','braises'),('Gué des brumes','gue')]:
        p.get_by_role('button',name=name,exact=True).click()
        p.wait_for_function(f"s.gameConfig.questLook==='{key}' && bridge.visible==={str(key=='gue').lower()}")
        assert p.evaluate(geometry)==before and p.evaluate('!m.dragonEncounter')
        if folder:
            p.screenshot(path=str(folder / (key+'.png')))
    assert not paid and not errors, (paid, errors)
    ctx.close()
    print('Compared both looks in place: identical camera, geometry, health, score and remaining gems.', flush=True)


def mobile(browser,origin):
    ctx,p,paid,errors=visit(browser,origin,True)
    p.get_by_role('button',name='Jump',exact=True).tap()
    p.wait_for_function('s.player.body.velocity.y<0')
    p.get_by_role('button',name='Melee Attack',exact=True).tap()
    p.wait_for_function("s.player.anims.currentAnim?.key==='ember_swing'")
    for name in ['Porte des braises','Gué des brumes']:
        b=p.get_by_role('button',name=name,exact=True)
        rect=b.bounding_box()
        assert 0<=rect['x'] and rect['x']+rect['width']<=391 and rect['height']>=44
        b.tap()
    p.reload()
    p.wait_for_function(f"{SCENE}?.gameModeManager?.activeMode?.fordArt?.river?.visible")
    assert not paid and not errors,(paid,errors)
    ctx.close()
    print('390×844 touch viewport: jump, sword, live style buttons and shared configuration reload.',flush=True)


def creator(browser,origin):
    for prompt,manual,expected,boss in [
        ('Un samouraï traverse un pont suspendu dans la brume',None,'gue',False),
        ('A moonlit forest guarded by a fire dragon',None,'braises',True),
        ('A moonlit forest for a quiet walk',None,'braises',False),
        ('Un dragon de feu garde la porte','gue','gue',False)
    ]:
        ctx=browser.new_context(service_workers='block')
        p,paid,errors=checks['observe_requests'](ctx,origin)
        p.goto(origin)
        p.get_by_role('button',name='Action Quest',exact=True).click()
        field=p.get_by_placeholder('e.g.',exact=False)
        choice=p.get_by_label('Décor d’Action Quest')
        if not manual:
            field.fill('un pont suspendu cyberpunk')
            assert choice.locator('option:checked').inner_text()=='Auto · selon le prompt'
        field.fill(prompt)
        if manual:
            choice.select_option(manual)
        else:
            title='Gué des brumes' if expected=='gue' else 'Porte des braises'
            assert choice.locator('option:checked').inner_text()=='Auto · '+title
        p.get_by_role('button',name='Generate',exact=True).click()
        p.wait_for_function(f"{SCENE}?.player?.body && {SCENE}.gameConfig.questLook==='{expected}'")
        assert p.evaluate(f'{SCENE}.gameConfig.sourcePrompt')==prompt
        assert p.evaluate(f'{SCENE}.gameConfig.gameType')=='platformer'
        assert p.evaluate(f'Boolean({SCENE}.gameModeManager.activeMode.dragonEncounter)')==boss
        assert not paid and not errors,(paid,errors)
        ctx.close()
    print('Guest creator: both automatic suggestions and manual override, source prompt and selected mode retained.',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--origin',default='http://127.0.0.1:4195')
    parser.add_argument('--captures',type=Path)
    args=parser.parse_args()
    if urlparse(args.origin).hostname not in ('127.0.0.1','localhost'):
        parser.error('Use a local build')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        desktop(browser,args.origin,args.captures)
        compare(browser,args.origin,args.captures)
        mobile(browser,args.origin)
        creator(browser,args.origin)
        browser.close()
