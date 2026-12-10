"""Playable dragon encounter against the local cache-only build; block external traffic."""
import argparse
import base64
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

checks = runpy.run_path(str(Path(__file__).with_name('test-bogdan-browser.py')))
SCENE = checks['SCENE']


def setup(browser, origin, mobile=False):
    context = browser.new_context(viewport={'width': 390 if mobile else 1024, 'height': 844 if mobile else 640},
                                  device_scale_factor=1, has_touch=mobile, is_mobile=mobile, service_workers='block')
    page, paid, errors = checks['observe_requests'](context, origin)
    page.set_default_timeout(12000)
    page.on('console', lambda m: errors.append(m.text) if 'Missing animation' in m.text or 'Texture key not found' in m.text else None)
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if '/assets/' in r.url and r.status >= 400 else None)
    page.goto(origin + '/#quest=braises')
    page.wait_for_function(f'{SCENE}?.player?.body.blocked.down && !window.__GAME_IS_TRANSITIONING')
    page.evaluate(f"""() => {{
      window.s={SCENE}; window.m=s.gameModeManager.activeMode; window.d=m.dragonEncounter;
      window.samples=[]; s.events.on('postupdate',()=>samples.push([d.phase,d.elapsed,s.player.x,s.player.body.bottom,m.pickups.hearts]));
    }}""")
    assert page.evaluate("d.health===4 && s.player.texture.key==='ember_samurai' && m.platforms.getLength()===4")
    return context, page, paid, errors


def desktop(browser, origin, capture, clip):
    ctx, p, paid, errors = setup(browser, origin)
    p.keyboard.down('ArrowRight')
    p.wait_for_function("s.player.x>d.sprite.x-138 && s.player.anims.currentAnim?.key==='ember_run'")
    p.keyboard.up('ArrowRight')
    # Stand in the fire once, then jump on the next raised-head pose.
    p.wait_for_function("samples.some((v,i)=>i && v[0]==='breath' && v[4]===samples[i-1][4]-1)")
    health = p.evaluate("m.pickups.hearts")
    assert health > 0
    p.wait_for_function("d.phase==='recover'")
    if clip:
        p.evaluate("""() => {
          window.parts=[]; const stream=document.querySelector('canvas').captureStream(25);
          window.rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
          rec.ondataavailable=e=>parts.push(e.data); rec.start();
        }""")
    p.wait_for_function("d.phase==='charge' && d.elapsed>575")
    p.evaluate("""() => {
      window.startOfDodge=samples.length;
      s.events.on('postupdate',function capture() {
        if(d.phase==='breath' && Number(d.sprite.frame.name)>=11 && s.player.body.bottom<d.sprite.y-65) {
          s.events.off('postupdate', capture);
          s.game.events.once('postrender',()=>window.dodgeImage=s.game.canvas.toDataURL('image/png').split(',')[1]);
        }
      });
    }""")
    p.keyboard.press('Space')
    p.wait_for_function("d.phase==='recover' || s.isGameOver")
    assert p.evaluate("!s.isGameOver && m.pickups.hearts") == health, p.evaluate('samples.slice(startOfDodge).filter((v,i)=>i%4===0)')
    assert p.evaluate('!!window.dodgeImage'), 'No airborne hero above the displayed flame'
    # Close in and use actual keyboard attacks until the exit opens.
    p.keyboard.down('ArrowRight')
    p.wait_for_function('s.player.x>d.sprite.x-88')
    p.keyboard.up('ArrowRight')
    for _ in range(4):
        if p.evaluate('d.defeated'):
            break
        p.wait_for_function("m.meleeCooldown<=0 && !s.isGameOver")
        p.keyboard.press('e')
        p.wait_for_function("m.meleeCooldown>0")
    p.wait_for_function('d.defeated && !d.bars.visible && !d.sprite.active')
    assert not p.evaluate('s.hasWon')
    p.keyboard.down('ArrowRight')
    p.wait_for_function('s.hasWon && s.isGameOver')
    p.keyboard.up('ArrowRight')
    if clip:
        data = p.evaluate("""() => new Promise(resolve=>{
          rec.onstop=()=>{const r=new FileReader(); r.onload=()=>resolve(r.result.split(',')[1]); r.readAsDataURL(new Blob(parts));};
          rec.stop();
        })""")
        clip.write_bytes(base64.b64decode(data))
    if capture:
        capture.write_bytes(base64.b64decode(p.evaluate('window.dodgeImage')))
    assert not paid and not errors, (paid, errors)
    print('Desktop: walked from spawn, took one breath, jumped the next, defeated dragon with sword, won at gate.', flush=True)
    ctx.close()


def mobile(browser, origin):
    ctx, p, paid, errors = setup(browser, origin, True)
    p.get_by_role('button',name='Jump',exact=True).tap()
    p.wait_for_function('s.player.body.velocity.y<0 && Number(s.player.frame.name)===16')
    p.get_by_role('button',name='Melee Attack',exact=True).tap()
    p.wait_for_function("s.player.anims.currentAnim?.key==='ember_swing'")
    # Place the player inside the locked exit to isolate the win condition,
    # then beside the dragon to exercise the mirrored breath.
    p.evaluate('s.player.body.reset(m.winZone.body.center.x, s.LOGICAL_FLOOR_Y-35)')
    p.wait_for_function("d.phase==='breath' && d.sprite.flipX && m.pickups.hearts===2")
    assert not p.evaluate('s.hasWon')
    for name in ['Village enneigé', 'Porte des braises']:
        button=p.get_by_role('button',name=name)
        box=button.bounding_box()
        assert 0<=box['x'] and box['x']+box['width']<=391 and box['height']>=44
        button.tap()
        assert p.evaluate('m.dragonEncounter===d && d.health===4 && m.pickups.hearts===2')
    p.reload()
    p.wait_for_function(f"{SCENE}?.gameModeManager?.activeMode?.dragonEncounter?.health===4")
    assert not paid and not errors, (paid, errors)
    print('Touch viewport: jump and sword, locked exit, mirrored fire, style switch, shared encounter reload.', flush=True)
    ctx.close()


def creator(browser, origin):
    ctx=browser.new_context(service_workers='block')
    p, paid, errors=checks['observe_requests'](ctx, origin)
    p.goto(origin)
    p.get_by_role('button',name='Action Quest',exact=True).click()
    p.get_by_label('Décor d’Action Quest').select_option('braises')
    p.get_by_placeholder('e.g.',exact=False).fill('a samurai walks beneath the moon')
    p.get_by_role('button',name='Generate',exact=True).click()
    p.wait_for_function(f"{SCENE}?.gameModeManager?.activeMode?.dragonEncounter?.health===4")
    cfg=p.evaluate(f"{SCENE}.gameConfig")
    assert cfg['gameType']=='platformer' and cfg['sourcePrompt']=='a samurai walks beneath the moon'
    cfg['bossEnabled']=False
    p.goto('about:blank')
    p.goto(checks['share_url'](origin,cfg))
    p.wait_for_function(f"{SCENE}?.gameModeManager?.activeMode?.winZone && !window.__GAME_IS_TRANSITIONING")
    assert p.evaluate(f"{SCENE}.gameConfig.bossEnabled===false && !{SCENE}.gameModeManager.activeMode.dragonEncounter")
    assert not paid and not errors, (paid, errors)
    ctx.close()
    print('Guest creator with selected look and a custom prompt; explicit boss opt-out honored.', flush=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--origin',default='http://127.0.0.1:4194')
    parser.add_argument('--capture',type=Path)
    parser.add_argument('--clip',type=Path)
    args=parser.parse_args()
    if urlparse(args.origin).hostname not in ('127.0.0.1','localhost'):
        parser.error('Use a local build')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        desktop(browser,args.origin,args.capture,args.clip)
        mobile(browser,args.origin)
        creator(browser,args.origin)
        browser.close()
