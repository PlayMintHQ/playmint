"""Playable terrain fixtures in Arcade Physics with all provider traffic blocked."""
import runpy
import shutil
from pathlib import Path

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']


def start(page, scenario, tier='normal'):
    assert page.goto(f'{audio["ORIGIN"]}/terrain-review?scenario={scenario}&difficulty={tier}',
                     wait_until='domcontentloaded').ok
    audio['enter'](page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode?.terrain')
    audio['grounded'](page)


def jump(page, touch):
    if touch:
        page.get_by_role('button', name='Jump', exact=True).tap()
    else:
        page.keyboard.press('Space')
    wait(page, 'playMintScene().player.body.velocity.y < -100')


def runner_gap(page, touch):
    page.evaluate("""() => {
      const mode = playMintScene().gameModeManager.activeMode;
      mode.obstacleTimer.paused = true;
      window.testRunnerGap = mode.terrain.gaps[0];
      mode.distance = testRunnerGap.left - 75;
    }""")
    wait(page, 'playMintScene().gameModeManager.activeMode.distance > testRunnerGap.left - 60')
    jump(page, touch)
    wait(page, """() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      return !s.isGameOver && m.distance > testRunnerGap.right + 45 &&
        (s.player.body.blocked.down || s.player.body.touching.down);
    }""")
    assert page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      return m.terrain.field.pool.every(({solid,tile}) => !solid.body.enable ||
        Math.abs(solid.body.left - tile.x) < 0.1 && Math.abs(solid.body.top - tile.y) < 0.1);
    }""")
    assert not page.evaluate('playMintScene().floor.body.enable')


def runner(page, scenario, cause, touch):
    start(page, scenario)
    for stage in range(1, 4):
        page.get_by_text(f'Level {stage} / 3', exact=True).wait_for()
        wait(page, 'playMintScene().gameModeManager.activeMode.terrain?.gaps.length > 0')
        audio['grounded'](page)
        runner_gap(page, touch)
        # Ordinary obstacles can still be emitted in a safe interval.
        assert page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          const original = m.nextSpawnX;
          const gap = m.terrain.gaps[0];
          const close = s.player.x + gap.left - m.distance;
          if (m.terrain.allowsObstacle(close)) return false;
          const candidate = m.terrain.gaps.map(g => s.player.x + g.right - m.distance + 560)
            .find(x => m.terrain.allowsObstacle(x));
          if (candidate == null) return false;
          m.nextSpawnX = () => candidate;
          m.spawnObstacle();
          m.nextSpawnX = original;
          return m.obstacles.countActive(true) > 0;
        }""")
        page.evaluate("""() => {
          const m = playMintScene().gameModeManager.activeMode;
          m.distance = m.finishDistance - 120;
        }""")
    page.get_by_role('button', name='Play Again').wait_for()
    assert page.evaluate('playMintScene().hasWon')
    again = page.get_by_role('button', name='Play Again', exact=True)
    (again.tap if touch else again.click)()
    wait(page, 'playMintScene()?.gameModeManager?.activeMode?.terrain?.gaps.length > 0 && !playMintScene().isGameOver')
    audio['grounded'](page)
    page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      m.obstacleTimer.paused = true;
      m.distance = m.terrain.gaps[0].left - 40;
    }""")
    wait(page, 'playMintScene().isGameOver')
    assert page.evaluate('playMintScene().deathCause') == cause
    print(f'PASS {scenario} three real gaps, obstacle exclusion, finish and {cause} on missed jump', flush=True)


def pursuit_across_gap(page):
    start(page, 'medieval')
    placed = page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      const chaser = m.enemies.getChildren().find((enemy) => enemy.encounter.role === 'chaser');
      const gap = m.terrainPlan.gaps[0];
      const edge = chaser.pursuit.home.edges.find(({to, start, end}) =>
        start < gap.left && end > gap.right && to.support.left >= gap.right - 2);
      if (!edge) return false;
      const p = s.player, b = p.body;
      b.reset(edge.end + 14, edge.to.y - (b.bottom - p.y));
      window.crossingNpc = chaser;
      window.crossingEnd = { left: gap.right, y: edge.to.y };
      return true;
    }""")
    assert placed
    wait(page, 'crossingNpc.pursuit.flight && crossingNpc.body.velocity.y < -100')
    wait(page, """() => crossingNpc.x > crossingEnd.left && Math.abs(crossingNpc.body.bottom - crossingEnd.y) < 3 &&
      (crossingNpc.body.touching.down || crossingNpc.body.blocked.down)""")
    print('PASS enemy crossed and landed beyond a genuine hazard opening', flush=True)


def pause_and_fall(page):
    start(page, 'endless', 'easy')
    audio_button = page.get_by_role('button', name='Audio settings')
    audio_button.click()
    wait(page, 'playMintScene().isGamePaused')
    before = page.evaluate('playMintScene().gameModeManager.activeMode.distance')
    page.wait_for_timeout(200)
    assert page.evaluate('playMintScene().gameModeManager.activeMode.distance') == before
    audio_button.click()
    wait(page, 'playMintScene().gameModeManager.activeMode.distance > 0')
    page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      m.obstacleTimer.paused = true;
      m.distance = m.terrain.gaps[0].left - 40;
    }""")
    wait(page, 'playMintScene().isGameOver')
    assert page.evaluate("playMintScene().deathCause === 'fall'")
    print('PASS scrolling terrain pauses and a missed chasm is fatal', flush=True)


def move_right(page, touch, held):
    if not touch:
        (page.keyboard.down if held else page.keyboard.up)('KeyD')
        return
    if not held:
        session = page.movement_session
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        session.detach()
        return
    session = page.context.new_cdp_session(page)
    page.movement_session = session
    button = page.get_by_role('button', name='Move Right', exact=True).bounding_box()
    point = {'x': round(button['x'] + button['width']/2), 'y': round(button['y'] + button['height']/2), 'id': 0}
    session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})


def touch_jump_while_moving(page):
    s = page.movement_session
    right = page.get_by_role('button', name='Move Right', exact=True).bounding_box()
    j = page.get_by_role('button', name='Jump', exact=True).bounding_box()
    point = lambda box, number: {'x': round(box['x']+box['width']/2), 'y': round(box['y']+box['height']/2), 'id': number}
    s.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point(right, 0), point(j, 1)]})


def quest(page, scenario, kind, tier, touch):
    start(page, scenario, tier)
    if scenario == 'rooftop' and tier == 'ultra':
        # The teleport for this terrain test lands beside a lethal defender.
        # Clear the approach before measuring the touch jump across the gap.
        page.evaluate("""() => {
          const m = playMintScene().gameModeManager.activeMode;
          for (const e of [...m.requiredEnemies]) while (e.health > 0) m.damageEnemy(e);
        }""")
    planned = page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      const gap = m.terrainPlan.gaps[0];
      const b = s.player.body;
      for (const e of m.enemies.getChildren()) e.encounter.wait = Infinity;
      window.testQuestGap = gap;
      // Preserve actual body geometry and compare takeoff/landing to its planes.
      b.reset(gap.left - 84, m.floorBodies[0].top - (b.bottom - s.player.y));
      return [gap.kind, m.floorBodies[0].top, m.floorBodies[1].top, m.floorBodies.length];
    }""")
    assert planned[0] == kind and planned[1] != planned[2] and planned[3] >= 3, planned
    move_right(page, touch, True)
    try:
        wait(page, 'playMintScene().player.x > testQuestGap.left - 58')
        if touch:
            touch_jump_while_moving(page)
            wait(page, 'playMintScene().player.body.velocity.y < -100')
        else:
            jump(page, False)
        wait(page, 'playMintScene().player.x > testQuestGap.right + 25')
    finally:
        move_right(page, touch, False)
    audio['grounded'](page)
    assert page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      return !s.isGameOver && Math.abs(s.player.body.bottom - m.floorBodies[1].top) < 3;
    }""")
    if kind == 'water':
        page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          const gap = m.terrainPlan.gaps[0];
          const enemy = [...m.requiredEnemies][0];
          enemy.body.reset((gap.left+gap.right)/2, gap.top - 100);
          enemy.body.setVelocity(0, 0);
        }""")
        page.get_by_text('2 enemies left').wait_for()
    for stage in range(1,4):
        page.get_by_text(f'Level {stage} / 3', exact=True).wait_for()
        wait(page, 'playMintScene().gameModeManager.activeMode.terrainPlan?.gaps.length > 0')
        page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          for (const e of [...m.requiredEnemies]) while (e.health > 0) m.damageEnemy(e);
          s.player.body.reset(m.winZone.x, m.winZone.y);
        }""")
    wait(page, 'playMintScene().gameModeManager.activeMode.boss?.active')
    boss_name = page.evaluate("playMintScene().gameModeManager.activeMode.contextBoss?.profile.verified.name ?? 'Guardian'")
    page.get_by_role('progressbar', name=boss_name, exact=True).wait_for()
    print(f'PASS {scenario} {tier} physical elevated landing, required enemies and a safe {boss_name} lane', flush=True)


def endless(page):
    start(page, 'endless', 'easy')
    runner_gap(page, False)
    count = page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      for (let i=0; i<120; i++) {
        m.distance += 480;
        m.terrain.update();
      }
      return [m.terrain.field.pool.length, m.terrain.gaps.length, m.terrain.ground.length, m.distance];
    }""")
    assert count[0] < 9 and count[1] < 7 and count[2] < 9 and count[3] > 57000, count
    print('PASS endless strip recycling over 57,000 simulated world pixels after a real jump', flush=True)


def legacy(page):
    audio['launch'](page, 'runner', 'forest')
    assert page.evaluate('playMintScene().floor.body.enable && !playMintScene().gameModeManager.activeMode.terrain')
    audio['launch'](page, 'platformer', 'forest', actionEnemyCount=0, progression={'levels': 3})
    assert page.evaluate('playMintScene().floor.body.enable && !playMintScene().gameModeManager.activeMode.terrain')
    placement = runpy.run_path(str(Path(__file__).with_name('test-level-finish-browser.py')))
    placement['seed_cached_quest'](page, 'tall')
    audio['launch'](page, 'platformer', 'lava', gameId='placement-cached-quest',
                    questEncounters={'version': 1}, terrain={'version': 1, 'kind': 'water'},
                    progression={'levels': 3}, actionEnemyCount=2, worldWidth=3600,
                    actionWalkSpeed=420, actionJumpHeight=650, actionGravity=1500)
    wait(page, "playMintScene()?.gameModeManager?.activeMode?.enemies?.getChildren()[0]?.texture.key === 'dyn_enemy'")
    assert page.evaluate('!!playMintScene().gameModeManager.activeMode.terrainPlan?.gaps.length')
    print('PASS shared legacy floors and a restored cached sprite over segmented terrain', flush=True)


if __name__ == '__main__':
    with audio['sync_playwright']() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', '--disable-webgl'])
        for touch, cases in (
            (False, [lambda p: quest(p, 'medieval', 'void', 'hard', False),
                     lambda p: quest(p, 'rooftop', 'void', 'easy', False),
                     lambda p: runner(p, 'volcanic', 'burn', False), endless, pause_and_fall, pursuit_across_gap, legacy]),
            (True, [lambda p: quest(p, 'jungle', 'water', 'normal', True),
                    lambda p: quest(p, 'rooftop', 'void', 'ultra', True),
                    lambda p: runner(p, 'river', 'drown', True)]),
        ):
            for case in cases:
                context, page, attempts, _, errors = audio['isolation'](browser, touch)
                try:
                    case(page)
                    assert not attempts, attempts
                    assert not errors, errors
                except Exception:
                    print(f"Browser errors {errors}; blocked writes {attempts}", flush=True)
                    raise
                finally:
                    context.close()
