"""Private offline Preview flow. Supply the original 32-byte comparison key file."""
import argparse
import hashlib
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
STYLES = ['Retro Enhanced', 'Illustrated Premium', 'Cinematic Premium', 'Historique']
MODES = {'quest': 'platformer', 'runner': 'runner', 'arena': 'shooter'}


def phone(browser, origin, landscape):
    ctx = browser.new_context(viewport={'width': 844 if landscape else 393, 'height': 390 if landscape else 850},
                              is_mobile=True, has_touch=True, device_scale_factor=2)
    ctx.add_cookies([dict(name="preview_probe", value="yes", url=origin)])
    blocked, errors = [], []
    def isolate(route):
        req = route.request
        if '/art-trial/' in req.url and 'preview_probe=yes' not in (req.header_value('cookie') or ''):
            errors.append('Missing same-origin cookie on artwork request')
        if req.method != 'GET' or urlsplit(req.url).path in ['/api/generate', '/api/animate']:
            blocked.append(urlsplit(req.url).path)
            route.abort()
        elif not req.url.startswith(origin + '/'):
            route.abort()
        elif urlsplit(req.url).path.startswith('/api/'):
            route.fulfill(status=404, json={})
        else:
            route.continue_()
    ctx.route('**/*', isolate)
    ctx.add_init_script(audio['PROBE'])
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    return ctx, page, blocked, errors


def snapshot_probe(page):
    page.evaluate("""() => {
      const scene = playMintScene(), mode = scene.gameModeManager.activeMode;
      window.pausedMode = mode;
      window.sameGame = () => playMintScene() === scene;
      const actors = [scene.player,...(mode.enemies?.getChildren() || []).filter(e => e.active)];
      const target = scene.textures.addDynamicTexture('trial-test-snapshot', 180, 180);
      window.actorState = () => JSON.stringify([scene.progress, ...actors.map(a =>
        [a.x,a.y,a.body.width,a.body.height,a.body.offset.x,a.body.offset.y,a.body.velocity.x,
          a.body.velocity.y,a.health,a.frame.name,a.anims?.currentFrame?.index])]);
      window.actorImages = async () => {
        const snapshots = [];
        for (const actor of [...actors, scene.arenaFloor || scene.bgLayers[0]]) {
          target.clear().draw(actor, 90, 90);
          snapshots.push(await new Promise(resolve => target.snapshot(im => resolve(im.src))));
        }
        return snapshots;
      };
      window.resumeTestScene = () => { scene.scene.resume(); };
      scene.scene.pause();
    }""")
    page.wait_for_function('window.__PHASER_GAME.scene.getScenes(false).some(s => s.scene.isPaused())')


def move_with_touch(page, mode):
    target = page.locator('[aria-label="Move"]') if mode == 'arena' else page.get_by_role('button', name='Move Right', exact=True)
    box = target.bounding_box()
    point = {'x': box['x'] + box['width'] * .5, 'y': box['y'] + box['height'] * .5, 'id': 0}
    start = page.evaluate('playMintScene().player.x')
    session = page.context.new_cdp_session(page)
    session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
    try:
        if mode == 'arena':
            point['x'] += box['width'] * .38
            session.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [point]})
        page.wait_for_function('x => playMintScene().player.x > x + 5', arg=start)
    finally:
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        session.detach()


def take_inputs(page, mode):
    if mode != 'runner':
        move_with_touch(page, mode)
    if mode == 'arena':
        page.get_by_role('button', name='Fire', exact=True).tap()
        audio['hear'](page, 'arenaShot')
    else:
        audio['grounded'](page)
        if mode == 'quest':
            page.get_by_role('button', name='Melee Attack', exact=True).tap()
            audio['wait'](page, 'playMintScene().gameModeManager.activeMode.meleeAttacks.getLength() > 0')
            page.get_by_role('button', name='Shoot', exact=True).tap()
            audio['wait'](page, 'playMintScene().gameModeManager.activeMode.projectiles.getLength() > 0')
        page.get_by_role('button', name='Jump', exact=True).tap()
        audio['hear'](page, 'jump')


def check_quest_equipment(page):
    page.evaluate("""()=>{const s=playMintScene(),m=s.gameModeManager.activeMode,l=s.loot;
 const take=id=>l.collect(l.spawn(id,s.player.x,s.player.y));take('axe');take('wand');take('triple');
 const live=()=>m.projectiles.countActive(true);m.shoot();if(live()!==3)throw Error('triple');
 for(const p of m.projectiles.getChildren())p.deactivate();l.state.effects.weapon.ms=1;l.tick(16,false);m.shoot();
 if(live()!==1 || l.state.gear.launcher!=='wand'||l.state.gear.blade!=='axe'||l.has('triple'))throw Error('restore');
 const boxes=m.gearBoxes.getChildren();if(boxes.length!==2)throw Error('containers');
 s.gameConfig.actionProjectileEnabled=false;m.projectilesEnabled=false;for(const p of m.projectiles.getChildren())p.deactivate();m.shoot();
 if(live() || ['rapid','triple','fire','bow','ice','boomerang','pierce','explosive','lightning'].some(id=>l.spawn(id,120,100)))throw Error('disabled');
 return 'PASS equipped axe/wand, triple, expiry, restored shot, containers and disabled projectiles';}""")


def exercise(browser, origin, key, slug, landscape):
    ctx, page, blocked, errors = phone(browser, origin, landscape)
    try:
        assert page.goto(f'{origin}/art-play/{slug}#{key}').ok
        audio['enter'](page)
        audio['wait'](page, 'playMintScene()?.player?.body && playMintScene()?.gameModeManager.activeMode')
        assert page.evaluate('playMintScene().gameConfig.gameType') == MODES[slug]
        audio['music'](page)
        selector = page.get_by_role('button', name='Direction artistique')
        assert 'Retro Enhanced' in selector.inner_text()
        if slug == 'arena':
            audio['wait'](page, 'playMintScene().gameModeManager.activeMode.enemies.countActive(true) >= 3')
        else:
            audio['grounded'](page)
        menu = page.get_by_role('button', name='Game menu', exact=True)
        menu.tap()
        assert page.get_by_role('button', name='Quick Edit', exact=True).is_visible()
        page.get_by_role('button', name='Audio settings', exact=True).tap()
        assert page.get_by_role('slider', name='Music volume').is_visible()
        page.get_by_role('button', name='Audio settings', exact=True).tap()
        menu.tap()
        snapshot_probe(page)
        state = page.evaluate('actorState()')
        images = []
        for style in STYLES + STYLES[:1]:
            assert style in selector.inner_text()
            images.append([hashlib.sha256(im.encode()).hexdigest() for im in page.evaluate('actorImages()')])
            assert page.evaluate('actorState()') == state
            if len(images) <= len(STYLES):
                selector.tap()
        assert images[0] == images[4] and len({sample[-1] for sample in images[:4]}) == 4, slug
        assert images[0][0] != images[3][0], slug
        if slug == 'arena':
            counts = page.evaluate("""async () => {
              const mode = window.pausedMode;
              const scene=mode.scene, old=scene.player.arcadeCue, sizes=[];
              for (const cue of [null,{action:'fire',start:scene.time.now}]) {
                scene.player.arcadeCue=cue;
                const im = new Image(); im.src = (await actorImages())[0]; await im.decode();
                const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
                const ctx = c.getContext('2d'); ctx.drawImage(im,0,0);
                const rgba = ctx.getImageData(0,0,c.width,c.height).data;
                let visible = 0;
                for(let i=3;i<rgba.length;i+=4) if (rgba[i]>96) visible++;
                sizes.push(visible);
              }
              scene.player.arcadeCue=old;
              return sizes;
            }""")
            assert min(counts) > 40 and min(counts) / max(counts) > .35, counts
        page.evaluate('resumeTestScene()')
        page.wait_for_function('playMintScene()?.player?.body')
        assert 'Retro Enhanced' in selector.inner_text()
        take_inputs(page, slug)
        selector.tap()
        assert page.evaluate('sameGame()')
        if slug == 'quest':
            page.evaluate('playMintScene().gameModeManager.activeMode.projectiles.getChildren().forEach(p => p.deactivate())')
            check_quest_equipment(page)
        assert page.evaluate("performance.getEntriesByType('resource').filter(e=>e.name.includes('/art-trial/')).length") == 1
        assert not errors and not blocked, (errors, blocked)
        print('PASS', slug, 'landscape' if landscape else 'portrait', len(images[0]), 'objects, four styles, exact restoration, input and audio', flush=True)
    finally:
        ctx.close()


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--origin', default='http://127.0.0.1:4310')
    args.add_argument('--key-file', type=Path, required=True)
    options = args.parse_args()
    with sync_playwright() as pw:
        for landscape in [False, True]:
            gpu = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if landscape else ['--disable-webgl']
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', *gpu])
            ctx, page, _, _ = phone(browser, options.origin, landscape)
            page.goto(options.origin + '/art-play/quest#' + '0' * 64)
            page.get_by_text('Ouvre le lien privé complet').wait_for()
            assert not page.locator('canvas').count()
            ctx.close()
            for slug in MODES:
                exercise(browser, options.origin, options.key_file.read_bytes().hex(), slug, landscape)
            browser.close()
