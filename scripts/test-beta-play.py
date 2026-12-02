"""Run against the Preview build. Pass the private key file to include the artwork comparison."""
import argparse
import base64
import io
import runpy
import shutil
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))


def enemy_view(page, role):
    # Draw the live actor through its normal Phaser renderer at a fixed origin.
    # This isolates its pixels from camera motion and other actors in the scene.
    data = page.evaluate('role => snapshotEnemy(role)', role)
    return Image.open(io.BytesIO(base64.b64decode(data.split(',', 1)[1]))).convert('RGB')


def compare_roles(page, toggle):
    page.evaluate("""() => {
      const scene = playMintScene(), mode = scene.gameModeManager.activeMode;
      scene.scene.pause();
      const target = scene.textures.addDynamicTexture('qa-enemy-snapshot', 128, 128);
      window.snapshotEnemy = role => new Promise(resolve => {
        const enemy = [...mode.requiredEnemies].find(e => e.encounter.role === role);
        target.clear().draw(enemy, 64, 64);
        target.snapshot(image => resolve(image.src));
      });
      window.encounterState = () => JSON.stringify([scene.progress, scene.player.x, scene.player.y,
        ...[...mode.requiredEnemies].map(e => [e.encounter.role, e.x, e.y, e.body.width, e.body.height,
          e.body.velocity.x, e.body.velocity.y, e.health, e.texture.key, e.frame.name])]);
      window.resumeEncounter = () => scene.scene.resume();
    }""")
    page.wait_for_function("window.__PHASER_GAME.scene.getScenes(false).some(s => s.scene.isPaused())")
    state = page.evaluate('encounterState()')
    for role in ['chaser', 'ranged', 'heavy']:
        before = enemy_view(page, role)
        toggle.tap()
        assert toggle.get_attribute('aria-pressed') == 'true'
        after = enemy_view(page, role)
        assert ImageChops.difference(before, after).getbbox(), role
        toggle.tap()
        assert toggle.get_attribute('aria-pressed') == 'false'
        assert ImageChops.difference(before, enemy_view(page, role)).getbbox() is None, role
        assert state == page.evaluate('encounterState()'), role
    page.evaluate('resumeEncounter()')


def run(browser, slug, mode, key=None):
    context, page, attempts, _, errors = audio['isolation'](browser, mobile=True)
    try:
        path = '/beta-play/' + slug + ('/' + key if key else '')
        assert page.goto(audio['ORIGIN'] + path).ok
        audio['enter'](page)
        audio['wait'](page, 'playMintScene()?.player?.body && playMintScene().gameModeManager.activeMode')
        assert page.evaluate('playMintScene().gameConfig.gameType') == mode
        toggle = page.get_by_role('button', name='Sprites Gemini', exact=True)
        if key and key != '0' * 64:
            assert toggle.is_visible()
            compare_roles(page, toggle)
        else:
            assert toggle.count() == 0
        audio['music'](page)
        if slug == 'arena':
            page.get_by_role('button', name='Fire', exact=True).tap()
            audio['hear'](page, 'arenaShot')
        else:
            audio['grounded'](page)
            page.get_by_role('button', name='Jump', exact=True).tap()
            audio['hear'](page, 'jump')
        assert not attempts and not errors, (attempts, errors)
        print('PASS', slug, 'mobile controls', 'with artwork round trip' if toggle.count() else 'with built-in sprites', flush=True)
    finally:
        context.close()


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--key-file', type=Path)
    key_file = args.parse_args().key_file
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', '--disable-webgl'])
        for slug, mode in [('runner', 'runner'), ('arena', 'shooter'), ('quest', 'platformer')]:
            run(browser, slug, mode)
        run(browser, 'quest', 'platformer', '0' * 64)
        if key_file:
            run(browser, 'quest', 'platformer', key_file.read_text().strip())
        browser.close()
