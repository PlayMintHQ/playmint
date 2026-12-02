"""Private offline Preview flow. Supply the original 32-byte comparison key file."""
import argparse
import hashlib
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
STYLES = ['Actuel', 'Illustré', 'Semi-réaliste']
MODES = {'quest': 'platformer', 'runner': 'runner', 'arena': 'shooter'}


def phone(browser, origin, landscape):
    ctx = browser.new_context(viewport={'width': 844 if landscape else 393, 'height': 390 if landscape else 850},
                              is_mobile=True, has_touch=True, device_scale_factor=2)
    blocked, errors = [], []
    def isolate(route):
        req = route.request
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
      window.sameGame = () => playMintScene() === scene;
      const actors = [scene.player,...(mode.enemies?.getChildren() || []).filter(e => e.active)];
      const target = scene.textures.addDynamicTexture('trial-test-snapshot', 180, 180);
      window.actorState = () => JSON.stringify([scene.progress, ...actors.map(a =>
        [a.x,a.y,a.body.width,a.body.height,a.body.offset.x,a.body.offset.y,a.body.velocity.x,
          a.body.velocity.y,a.health,a.frame.name,a.anims?.currentFrame?.index])]);
      window.actorImages = async () => {
        const snapshots = [];
        for (const actor of actors) {
          target.clear().draw(actor, 90, 90);
          snapshots.push(await new Promise(resolve => target.snapshot(im => resolve(im.src))));
        }
        return snapshots;
      };
      window.resumeTestScene = () => scene.scene.resume();
      scene.scene.pause();
    }""")
    page.wait_for_function('window.__PHASER_GAME.scene.getScenes(false).some(s => s.scene.isPaused())')


def take_inputs(page, mode):
    if mode == 'arena':
        page.get_by_role('button', name='Fire', exact=True).tap()
        audio['hear'](page, 'arenaShot')
    else:
        audio['grounded'](page)
        if mode == 'quest':
            page.get_by_role('button', name='Melee Attack', exact=True).tap()
            page.get_by_role('button', name='Shoot', exact=True).tap()
        page.get_by_role('button', name='Jump', exact=True).tap()
        audio['hear'](page, 'jump')


def exercise(browser, origin, key, slug, landscape):
    ctx, page, blocked, errors = phone(browser, origin, landscape)
    try:
        assert page.goto(f'{origin}/art-play/{slug}#{key}').ok
        audio['enter'](page)
        audio['wait'](page, 'playMintScene()?.player?.body && playMintScene()?.gameModeManager.activeMode')
        assert page.evaluate('playMintScene().gameConfig.gameType') == MODES[slug]
        audio['music'](page)
        selector = page.get_by_role('button', name='Direction artistique')
        assert selector.is_visible()
        if slug == 'arena':
            audio['wait'](page, 'playMintScene().gameModeManager.activeMode.enemies.countActive(true) >= 3')
        else:
            audio['grounded'](page)
        snapshot_probe(page)
        state = page.evaluate('actorState()')
        images = []
        for style in STYLES + STYLES[:1]:
            assert style in selector.inner_text()
            images.append([hashlib.sha256(im.encode()).hexdigest() for im in page.evaluate('actorImages()')])
            assert page.evaluate('actorState()') == state
            if len(images) < 4:
                selector.tap()
        assert images[0] == images[3] and all(len(set(sample)) == 3 for sample in zip(*images[:3])), slug
        page.evaluate('resumeTestScene()')
        selector.tap()
        take_inputs(page, slug)
        selector.tap()
        assert page.evaluate('sameGame()')
        assert page.evaluate("performance.getEntriesByType('resource').filter(e=>e.name.includes('/art-trial/')).length") == 1
        assert not errors and not blocked, (errors, blocked)
        print('PASS', slug, 'landscape' if landscape else 'portrait', len(images[0]), 'actors, three styles, exact restoration, input and audio', flush=True)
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
