"""Run fixture campaigns and attacks in real Phaser with no network writes."""
import os
import runpy
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait, enter = audio['wait'], audio['enter']
origin = audio['ORIGIN']
loot = runpy.run_path(str(Path(__file__).with_name('test-loot-browser.py')))
placement = runpy.run_path(str(Path(__file__).with_name('test-level-finish-browser.py')))
ART = Path(os.environ.get('PLAYMINT_BOSS_SCREENSHOTS', '/tmp/playmint-boss-evidence'))
ART.mkdir(exist_ok=True, parents=True)
PROBE = """
window.bossScene = () => playMintScene()?.gameModeManager?.activeMode;
window.bossCombat = () => bossScene()?.contextBoss || bossScene()?.boss?.context;
"""
NAMES = {'dragon': 'Cinderwing', 'robot': 'Siege Automaton', 'sorcerer': 'The Hollow Magus', 'champion': 'The Iron Warden'}


def preview(page, name, full=False, tier='normal'):
    assert page.goto(f'{origin}/boss-review?mode={name}&difficulty={tier}' +
                     ('&campaign=full' if full else '')).ok
    enter(page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode && playMintScene()?.player?.body')
    page.evaluate(PROBE)
    audio['music'](page)


def quest_gates(page, levels):
    for stage in range(1, levels + 1):
        wait(page, f'playMintScene().progress.stage === {stage} && !playMintScene().stageComplete')
        page.evaluate("""() => {
          const s = playMintScene(), m = bossScene();
          if (!m.requiredEnemies.size) throw Error('expected combat gate');
          m.reachExit();
          if (m.boss || s.stageComplete) throw Error('gate opened before enemy clearance');
          for (const e of [...m.requiredEnemies]) while (e.health > 0) m.damageEnemy(e);
          s.player.body.reset(m.winZone.x, m.winZone.y + 43);
        }""")
    wait(page, 'bossCombat()')
    geometry = page.evaluate("""() => {
      const m = bossScene(), b = m.boss.body;
      const foot = m.boss.y + (m.boss.texture.key === 'context-boss-sorcerer' ? 85 : 80) - m.boss.displayOriginY;
      return [b.bottom, foot, m.bossLane.y, m.bossLane.right - m.bossLane.left,
        m.solidBodies.some(o => o.top < b.bottom - 1 && o.bottom > b.top && o.left < b.right && o.right > b.left)];
    }""")
    assert abs(geometry[0] - geometry[2]) < 2 and abs(geometry[1] - geometry[2]) < 2, geometry
    assert geometry[3] > 170 and not geometry[4], geometry


def set_quest_distance(page, distance):
    page.evaluate("""distance => {
      const s = playMintScene(), m = bossScene(), b = m.boss;
      const p = s.player, feet = p.body.bottom - p.y;
      p.body.reset(b.x - distance, m.bossLane.y - feet);
      p.setFlipX(false);
    }""", distance)


def pause_test(page, touch):
    button = page.get_by_role('button', name='Audio settings', exact=True)
    (button.tap if touch else button.click)()
    wait(page, 'playMintScene().isGamePaused')
    before = page.evaluate('bossCombat().remaining')
    page.wait_for_timeout(340)
    assert page.evaluate('bossCombat().remaining') == before
    (button.tap if touch else button.click)()
    wait(page, '!playMintScene().isGamePaused')


def dragon(page, touch):
    preview(page, 'dragon', full=True)
    quest_gates(page, 3)
    bar = page.get_by_role('progressbar', name=NAMES['dragon'])
    assert bar.get_attribute('max') == '11'
    assert page.evaluate("bossCombat().fighter.texture.key === 'context-boss-dragon'")
    set_quest_distance(page, 166)
    page.evaluate("""() => {
      const p = playMintScene().player.body.center;
      playMintScene().loot.spawn('shield', p.x, p.y);
    }""")
    wait(page, 'playMintScene().loot.has("shield")')
    wait(page, "bossCombat().phase === 'prepare' && bossCombat().pattern === 'fire-breath'")
    pause_test(page, touch)
    page.screenshot(path=str(ART / ('dragon-mobile.png' if touch else 'dragon-desktop.png')))
    wait(page, 'bossCombat().shots.countActive(true) > 0')
    wait(page, '!playMintScene().loot.has("shield")')
    assert page.evaluate('playMintScene().progress.hearts') == 3
    wait(page, 'playMintScene().progress.hearts === 2')
    page.evaluate("""() => {
      bossCombat().remaining = 8000;
      bossCombat().setPhase('recover');
    }""")
    set_quest_distance(page, 74)
    if touch:
        page.get_by_role('button', name='Melee Attack', exact=True).tap()
    else:
        page.keyboard.press('KeyE')
    wait(page, 'bossCombat().fighter.health === 10')
    if touch:
        page.get_by_role('button', name='Shoot', exact=True).tap()
    else:
        page.keyboard.press('KeyF')
    wait(page, 'bossCombat().fighter.health === 9')
    page.evaluate('while (bossCombat().fighter.health > 0) bossScene().damageEnemy(bossCombat().fighter)')
    wait(page, 'playMintScene().hasWon')
    audio['hear'](page, 'victory')
    assert page.evaluate('bossCombat().shots.countActive(true) === 0')
    print(f'PASS dragon 3-level gate, real fire, shield, damage, pause, separate attacks, and victory ({touch=})', flush=True)


def robot(page, touch, files):
    preview(page, 'robot', full=True)
    audio['combat_music'](page, files)
    for stage in range(1, 4):
        wait(page, f'playMintScene().progress.stage === {stage} && !playMintScene().stageComplete && bossScene().currentWave === {stage}')
        page.evaluate("""() => {
          const m = bossScene();
          for (const e of m.enemies.getChildren().slice()) while (e.health > 0) m.damageEnemy(e);
        }""")
    wait(page, 'bossCombat()')
    bar = page.get_by_role('progressbar', name=NAMES['robot'])
    assert bar.get_attribute('max') == '24'
    assert page.evaluate("bossCombat().fighter.texture.key === 'context-boss-robot' && bossCombat().fighter.body.isCircle")
    assert audio['count'](page, 'arenaShot') == 0
    wait(page, "bossCombat().phase === 'prepare' && bossCombat().pattern === 'energy-volley'")
    page.screenshot(path=str(ART / ('robot-mobile.png' if touch else 'robot-desktop.png')))
    wait(page, 'bossCombat().shots.countActive(true) > 0')
    wait(page, 'playMintScene().progress.hearts < 3')
    wait(page, "bossCombat().phase === 'prepare' && bossCombat().pattern === 'charged-bolt'")
    page.evaluate("""() => {
      const s = playMintScene(), m = bossScene(), b = bossCombat();
      s.damageImmune = false;
      b.fighter.health = b.tuning.health / 2;
      b.setPhase('recover'); b.remaining = 0; b.cycle = 2;
      for (const p of b.shots.getChildren()) p.deactivate();
    }""")
    wait(page, "bossCombat().phase === 'prepare' && bossCombat().pattern === 'targeted-pulse'")
    hp = page.evaluate('playMintScene().progress.hearts')
    page.evaluate("""() => {
      const s = playMintScene(), b = bossCombat(), m = bossScene(), from = b.target;
      for (const y of [-96, 96]) {
        const toY = from.y + y;
        if (toY > 66 && toY < m.worldHeight - 66 && m.hasLineOfSight(from.x, from.y, from.x, toY)) {
          s.player.body.reset(from.x, toY); return;
        }
      }
      throw Error('no open dodge position');
    }""")
    wait(page, "bossCombat().phase === 'attack'")
    assert page.evaluate('playMintScene().progress.hearts') == hp
    page.evaluate("""() => {
      const s = playMintScene(), m = bossScene(), b = bossCombat();
      b.setPhase('recover'); b.remaining = 15000;
      let found = false;
      for (const x of [-95, 95, 0]) {
        const y = x === 0 ? 99 : 0;
        const tx = b.fighter.x + x, ty = b.fighter.y + y;
        if (tx < 40 || ty < 40 || tx > m.worldWidth - 40 || ty > m.worldHeight - 40 ||
            !m.hasLineOfSight(b.fighter.x, b.fighter.y, tx, ty)) continue;
        s.player.body.reset(tx, ty);
        s.player.rotation = Math.atan2(-y, -x);
        s.loot.spawn('triple', tx, ty);
        m.fireCooldown = 0;
        found = true; break;
      }
      if (!found) throw Error('no open manual aim position');
    }""")
    wait(page, 'playMintScene().loot.has("triple")')
    loot['fire'](page, touch)
    wait(page, 'bossCombat().fighter.health === 11')
    page.wait_for_timeout(320)
    assert page.evaluate('bossCombat().fighter.health') == 11
    for effect, expected_hp in [('rapid', 10), ('pierce', 9)]:
        loot['collect'](page, effect)
        page.evaluate('bossScene().fireCooldown = 0')
        loot['fire'](page, touch)
        if effect == 'rapid':
            assert page.evaluate('bossScene().fireCooldown < bossScene().fireRate * .62')
        page.wait_for_function('hp => bossCombat().fighter.health === hp', arg=expected_hp)
        page.wait_for_timeout(200)
        assert page.evaluate('bossCombat().fighter.health') == expected_hp
    page.evaluate('''() => {
      const s = playMintScene(), b = bossCombat();
      s.loot.state.effects.weapon.ms = 0;
      b.remaining = 60000;
    }''')
    for expected_hp in range(8, -1, -1):
        wait(page, 'bossScene().fireCooldown <= 0')
        loot['fire'](page, touch)
        page.wait_for_function('hp => bossCombat().fighter.health === hp', arg=expected_hp)
    wait(page, 'playMintScene().hasWon')
    audio['hear'](page, 'victory')
    print(f'PASS robot stages, energy volley, aimed bolt, dodgeable pulse, manual aim, Triple/Rapid/Piercing, and unboosted finishing shots ({touch=})', flush=True)


def other(page, name, tier, touch):
    preview(page, name, tier=tier)
    quest_gates(page, 1)
    assert page.get_by_role('progressbar', name=NAMES[name]).get_attribute('max') == ('18' if name == 'sorcerer' else '10')
    distance, pattern = (168, 'arcane-rune') if name == 'sorcerer' else (143, 'charge')
    set_quest_distance(page, distance)
    wait(page, f"bossCombat().phase === 'prepare' && bossCombat().pattern === '{pattern}'")
    page.screenshot(path=str(ART / f'{name}-{tier}.png'))
    if name == 'sorcerer':
        wait(page, 'playMintScene().isGameOver')
        assert page.evaluate("playMintScene().progress.maxHearts === 1 && !playMintScene().hasWon")
        button = page.get_by_role('button', name='Play Again')
        (button.tap if touch else button.click)()
        wait(page, "playMintScene()?.progress.hearts === 1 && !playMintScene().isGameOver && bossScene() && !bossCombat()")
    else:
        wait(page, "bossCombat().phase === 'attack' && bossCombat().fighter.body.velocity.x < -100")
        assert page.evaluate('playMintScene().progress.maxHearts === 5')
    print(f'PASS {name} distinct art and {pattern}, {tier} health and lifecycle ({touch=})', flush=True)


def missing_fixture(page):
    page.route('**/assets/bosses/dragon.png', lambda route: route.fulfill(status=404, body='missing fixture'))
    preview(page, 'dragon', tier='hard')
    page.evaluate("""() => {
      const m = bossScene();
      for (const e of [...m.requiredEnemies]) while (e.health > 0) m.damageEnemy(e);
      m.reachExit();
    }""")
    page.get_by_role('progressbar', name='Guardian').wait_for()
    page.get_by_text('Requested boss artwork unavailable').wait_for()
    assert page.evaluate('playMintScene().progress.maxHearts === 2 && !bossCombat()')
    print('PASS missing asset falls back to the real classic Guardian on Hard', flush=True)


def cached_replay(page):
    preview(page, 'dragon')
    profile = page.evaluate('playMintScene().gameConfig.contextualBoss')
    placement['seed_cached_quest'](page, 'tall')
    audio['launch'](page, 'platformer', 'forest', gameId='placement-cached-quest',
                    progression={'levels': 1}, questEncounters={'version': 1}, contextualBoss=profile,
                    actionEnemyCount=2, worldWidth=3000)
    wait(page, "playMintScene()?.player?.texture.key === 'dyn_player'")
    page.evaluate(PROBE)
    quest_gates(page, 1)
    assert page.evaluate("bossCombat().fighter.texture.key === 'context-boss-dragon' && playMintScene().player.texture.key === 'dyn_player'")
    print('PASS contextual boss survives serialized share boot and restored cached artwork', flush=True)


def browser_image_qa(browser, dev_origin):
    context = browser.new_context()
    unwanted = []

    def static_only(route):
        if route.request.method != 'GET' or not route.request.url.startswith(dev_origin + '/'):
            unwanted.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    context.route('**/*', static_only)
    page = context.new_page()
    page.route('**/__boss_qa_test', lambda route: route.fulfill(content_type='text/html', body='<!doctype html>'))
    assert page.goto(dev_origin + '/__boss_qa_test').ok
    results = page.evaluate('''async () => {
      const { planBoss } = await import('/src/game/bosses/profile.js');
      const { prepareBossAsset } = await import('/src/game/assetPipeline/bossAsset.js');
      const profile = planBoss({ gameType: 'platformer', progression: { levels: 3 },
        sourcePrompt: 'In a medieval castle, defeat a fire-breathing dragon.' });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1024;
      const paint = canvas.getContext('2d');
      paint.fillStyle = '#ff00ff';
      paint.fillRect(0, 0, 1024, 1024);
      const sprite = new Image();
      sprite.src = '/assets/bosses/dragon.png';
      await sprite.decode();
      paint.imageSmoothingEnabled = false;
      paint.drawImage(sprite, 176, 274, 672, 451);
      const reviewIdentity = () => ({ identity: profile.requested.label, perspective: 'side' });
      const simulatedImage = () => canvas.toDataURL('image/png');
      const valid = await prepareBossAsset(profile, { simulatedImage, reviewIdentity });
      if (valid.status !== 'reviewed') return [valid.status];
      const cropped = new Image();
      cropped.src = valid.image.src;
      await cropped.decode();
      paint.fillStyle = '#192c23';
      paint.fillRect(0, 0, 1024, 1024);
      const invalid = await prepareBossAsset(profile, { simulatedImage, reviewIdentity });
      return [valid.status, cropped.width, cropped.height, invalid.status];
    }''')
    assert results[0] == 'reviewed' and max(results[1:3]) == 164 and results[3] == 'invalid-image', results
    assert not unwanted, unwanted
    context.close()
    print('PASS browser canvas keyed and cropped a simulated Gemini sprite and rejected a solid unusable image', flush=True)


def main():
    executable = shutil.which('chromium')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=executable, args=[
            '--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required',
        ])
        qa_root = os.environ.get('PLAYMINT_BOSS_QA_DEV_URL', '').rstrip('/')
        if qa_root:
            browser_image_qa(browser, qa_root)
        for touch, testcase in [(False, 'dragon'), (True, 'dragon'), (False, 'robot'), (True, 'robot'),
                                (True, 'sorcerer'), (False, 'champion'), (False, 'fallback'), (False, 'replay')]:
            context, page, attempts, files, errors = audio['isolation'](browser, mobile=touch)
            if testcase == 'dragon':
                dragon(page, touch)
            elif testcase == 'robot':
                robot(page, touch, files)
            elif testcase == 'fallback':
                missing_fixture(page)
            elif testcase == 'replay':
                cached_replay(page)
            else:
                other(page, testcase, 'ultra' if testcase == 'sorcerer' else 'easy', touch)
            assert not attempts, attempts
            assert not errors, errors
            context.close()
    print('PASS zero network mutations or provider requests across all browser scenarios')


if __name__ == '__main__':
    main()
