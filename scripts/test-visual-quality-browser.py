"""Compare the same games in real Phaser using sandboxed local artwork."""
import os
import runpy
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait, enter = audio['wait'], audio['enter']
origin = audio['ORIGIN']
shots = Path(os.environ.get('PLAYMINT_VISUAL_EVIDENCE', '/tmp/playmint-visual-quality'))
shots.mkdir(exist_ok=True, parents=True)
PROBE = """
window.vqScene = () => playMintScene();
window.vqMode = () => vqScene()?.gameModeManager?.activeMode;
"""


def open_review(page, mode, look):
    assert page.goto(f'{origin}/visual-quality-review?mode={mode}&look={look}').ok
    enter(page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode && playMintScene()?.player?.body')
    page.evaluate(PROBE)
    audio['music'](page)


def snapshot(page, kind, look, touch):
    tag = 'touch' if touch else 'desktop'
    page.screenshot(path=str(shots / f'{kind}-{look}-{tag}.jpg'), type='jpeg', quality=90)


def quest(page, look, touch):
    open_review(page, 'quest', look)
    expect = 'vq-quest-hero' if look == 'after' else 'fox'
    assert page.evaluate('vqScene().player.texture.key') == expect
    audio['grounded'](page)
    # Sample resting geometry after the native landing squash has finished.
    wait(page, '!vqScene().tweens.isTweening(vqScene().player)')
    state = page.evaluate("""() => {
      const s = vqScene(), m = vqMode();
      const p = s.player, feet = p.body.bottom - p.y;
      const tile = m.floorBodies.find((b) => b.right > b.left + 420);
      const roles = {};
      for (const e of m.requiredEnemies) roles[e.encounter.role] = e.texture.key;
      const support = [...m.requiredEnemies].slice(0, 3).map((e) => {
        const { body, patrolLane } = e;
        return [body.width, body.height, Math.abs(body.bottom - patrolLane.y) < 2,
          m.solidBodies.some(o => o.top < body.bottom - 1 && o.bottom > body.top &&
            o.left < body.right && o.right > body.left)];
      });
      const gap = m.terrainPlan.gaps[0];
      p.body.reset(Math.min(tile.right - 190, gap.left - 134), tile.top - feet);
      s.damageImmune = true;
      return { geometry: m.terrainPlan, player: [p.body.width, p.body.height],
        enemies: m.requiredEnemies.size, support, roles, water: gap.kind, styled: !!m.terrain.lips && !!m.platformLips };
    }""")
    assert state['styled'] == (look == 'after') and state['water'] == 'water', state
    assert state['enemies'] >= 3 and all(a[2] and not a[3] for a in state['support']), state
    prefix = 'vq-quest-' if look == 'after' else 'encounter-medieval-quest-'
    assert all(state['roles'].get(role) == prefix + role for role in ['chaser', 'ranged', 'heavy']), state
    page.wait_for_timeout(350)
    snapshot(page, 'quest', look, touch)
    page.evaluate("""() => {
      const s = vqScene(), m = vqMode();
      const gap = m.terrainPlan.gaps[0];
      s.player.body.reset((gap.left + gap.right) / 2, gap.top - 65);
    }""")
    wait(page, "vqScene().isGameOver && vqScene().deathCause === 'drown'")
    if look == 'after':
        button = page.get_by_role('button', name='Play Again')
        (button.tap if touch else button.click)()
        wait(page, "vqScene()?.player?.texture.key === 'vq-quest-hero' && !vqScene().isGameOver")
        page.evaluate("vqScene().playPlayerAnim('run')")
        assert page.evaluate("vqScene().anims.exists('vq-quest-walk')")
    return {key: state[key] for key in ['geometry', 'player', 'enemies']}


def arena(page, look, touch):
    open_review(page, 'arena', look)
    expected = 'vq-arena-hero' if look == 'after' else 'topdown_player'
    wait(page, 'vqMode()?.enemies.countActive(true) >= 3')
    state = page.evaluate("""() => {
      const s = vqScene(), m = vqMode();
      const player = s.player;
      const roles = Object.fromEntries(m.enemies.getChildren().map(e => [e.encounter.role, e.texture.key]));
      s.damageImmune = true;
      return { player: [player.texture.key, player.body.radius], roles, cover: m.coverRects.map(r => [r.x, r.y, r.width, r.height]),
        floor: s.arenaGroundSource, stage: s.progress.stage };
    }""")
    assert state['player'][0] == expected, state
    prefix = 'vq-arena-' if look == 'after' else 'encounter-cyberpunk-arena-'
    assert all(state['roles'].get(role) == prefix + role for role in ['chaser', 'ranged', 'heavy'])
    # Capture the moving cast after entering the playable Arena, then use its
    # actual manual fire control. No projectile is sent before input.
    page.wait_for_timeout(700)
    assert audio['count'](page, 'arenaShot') == 0
    snapshot(page, 'arena', look, touch)
    if touch:
        page.get_by_role('button', name='Fire', exact=True).tap()
    else:
        page.keyboard.press('KeyF')
    audio['hear'](page, 'arenaShot')
    return { 'radius': state['player'][1], 'cover': state['cover'], 'floor': state['floor'], 'stage': state['stage'] }


def runner(page, look, touch):
    open_review(page, 'runner', look)
    wait(page, 'vqMode()?.terrain?.gaps.length > 0')
    audio['grounded'](page)
    page.evaluate('vqMode().obstacleTimer.paused = true')
    geometry = page.evaluate("""touch => {
      const m = vqMode(), t = m.terrain;
      const gap = t.gaps[0];
      m.distance = gap.left - (touch ? 114 : 245);
      return { left: gap.left, right: gap.right, top: gap.top, kind: gap.kind,
        style: !!t.field.lips, jump: vqScene().gameConfig.jumpForce };
    }""", touch)
    assert geometry.pop('style') == (look == 'after')
    assert geometry['kind'] == 'lava'
    page.wait_for_timeout(65)
    snapshot(page, 'runner', look, touch)
    page.evaluate('vqMode().distance = vqMode().terrain.gaps[0].left - 280')
    audio['grounded'](page)
    if touch:
        page.get_by_role('button', name='Jump', exact=True).tap()
    else:
        page.keyboard.press('Space')
    wait(page, 'vqScene().player.body.velocity.y < -100')
    page.evaluate('''() => {
      const m = vqMode();
      const p = vqScene().player;
      m.distance = m.terrain.gaps[0].left - 37;
      p.body.reset(p.x, vqScene().LOGICAL_FLOOR_Y - 36);
      p.body.setVelocityY(0);
    }''')
    wait(page, "vqScene().isGameOver && vqScene().deathCause === 'burn'")
    return geometry


def missing_fixture(page):
    page.route('**/assets/visual-quality/arena-hero.png', lambda route: route.fulfill(status=404, body='missing fixture'))
    page.route('**/assets/visual-quality/arena-heavy.png', lambda route: route.fulfill(status=404, body='missing fixture'))
    open_review(page, 'arena', 'after')
    assert page.evaluate("vqScene().player.texture.key === 'topdown_player'")
    assert page.evaluate("Object.values(vqMode().encounterRoster.actors).every(a => a.texture.startsWith('encounter-cyberpunk-arena-'))")
    print('PASS missing fixture keeps the original character and compatible roster playable', flush=True)


def image_processing(browser, dev):
    context = browser.new_context()
    attempts = []
    def scrub(route):
        if route.request.method != 'GET' or not route.request.url.startswith(dev + '/'):
            attempts.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    context.route('**/*', scrub)
    page = context.new_page()
    page.route('**/__visual_qa', lambda route: route.fulfill(content_type='text/html', body='<!doctype html>'))
    assert page.goto(dev + '/__visual_qa').ok
    answer = page.evaluate("""async () => {
      const { inspectVisualSlot, auditGeneratedSprites } = await import('/src/game/visualQuality/audit.js');
      const { makeArtDirection, artDirectionKey } = await import('/src/game/visualQuality/direction.js');
      const { localDesign, buildFinalPrompt, buildPropsGridPrompt } = await import('/src/game/assetPipeline/promptDesigner.js');
      const game = { gameType: 'platformer', themeKey: 'forest' };
      const d = localDesign(game);
      const direction = makeArtDirection(game, d);
      d.styleGuide.artDirection = direction;
      const prompt = buildFinalPrompt('enemy', d.subjects, d.styleGuide, { gameType: game.gameType });
      const grid = buildPropsGridPrompt(['enemy', 'platform', 'collectible'], d.subjects, d.styleGuide);
      const full = document.createElement('canvas');
      full.width = full.height = 64;
      const ctx = full.getContext('2d');
      ctx.fillStyle = '#283b64';
      ctx.fillRect(19, 14, 26, 34);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 64, 1);
      const fixed = await inspectVisualSlot(full, { slot: 'enemy', direction });
      const blank = document.createElement('canvas');
      blank.width = blank.height = 32;
      const images = { enemy: blank, player: full };
      const meta = { player: {}, enemy: {} };
      await auditGeneratedSprites(images, meta, direction);
      const verifiedReplacement = { image: fixed.image, directionKey: artDirectionKey(direction), verifiedIdentity: 'guard',
        geometryKey: '64x64', slot: 'enemy', report: fixed.report };
      const restored = await inspectVisualSlot(blank, { identity: 'guard', slot: 'enemy', geometryKey: '64x64', direction, verifiedReplacement });
      const refused = await inspectVisualSlot(blank, { identity: 'different', slot: 'enemy', geometryKey: '64x64', direction, verifiedReplacement });
      return [fixed.image.width, fixed.report.correction, meta.player.visualQuality.status,
        meta.enemy.dropped, !images.enemy, restored.report.correction, refused.report.status,
        prompt.includes('Shared world art direction'), !!grid?.prompt.includes('Shared world art direction')];
    }""")
    assert answer == [64, 'removed-detached-edge-bar', 'review', True, True, 'verified-compatible-reuse', 'invalid', True, True], answer
    assert not attempts, attempts
    context.close()
    print('PASS simulated sprites, detached artifact correction, compatible replacement, invalid fallback, and shared prompt composition', flush=True)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        dev = os.environ.get('PLAYMINT_VISUAL_QA_DEV_URL')
        if dev:
            image_processing(browser, dev)
        for touch in (False, True):
            for mode in [quest, arena, runner]:
                results = []
                for look in ['before', 'after']:
                    context, page, attempts, _, errors = audio['isolation'](browser, mobile=touch)
                    results.append(mode(page, look, touch))
                    assert not attempts, attempts
                    assert not errors, errors
                    context.close()
                assert results[0] == results[1], (mode.__name__, touch, results)
                print(f'PASS {mode.__name__} before/after geometry and live controls ({touch=})', flush=True)
        context, page, attempts, _, errors = audio['isolation'](browser)
        missing_fixture(page)
        assert not attempts, attempts
        assert not errors, errors
        context.close()


if __name__ == '__main__':
    main()
