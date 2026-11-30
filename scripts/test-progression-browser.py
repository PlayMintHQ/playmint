"""Run campaign gameplay with local assets and all non-GET requests blocked."""

import runpy
import shutil
from pathlib import Path


audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']
launch = audio['launch']


def health(page, _files):
    for mode, difficulty, total in [('platformer', 2, 5), ('shooter', 5, 3), ('platformer', 8, 2), ('shooter', 10, 1)]:
        launch(page, mode, 'ice', difficulty=difficulty, actionEnemyCount=1,
               shooterEnemiesPerWave=1, shooterEdge='wall', shooterHazard='none', shooterEnemySpeed=40)
        page.get_by_label(f'Health {total} of {total}', exact=True).wait_for()
        page.keyboard.press('KeyG')
        page.evaluate("""() => {
          const s = playMintScene();
          const enemy = s.gameModeManager.activeMode.enemies.getChildren()[0];
          enemy.body.reset(s.player.body.center.x, s.player.body.center.y);
        }""")
        page.get_by_label(f'Health {total - 1} of {total}', exact=True).wait_for()
        if total > 1:
            page.evaluate("""() => {
              const s = playMintScene();
              s.damagePlayer();
              s.damagePlayer();
            }""")
            assert page.evaluate('playMintScene().progress.hearts') == total - 1
        else:
            page.get_by_role('button', name='Play Again').click()
            page.get_by_label('Health 1 of 1', exact=True).wait_for()
    print('PASS all four health presets, contact damage, immunity, zero-health Game Over and full retry health')


def runner(page, _files):
    launch(page, 'runner', 'lava')
    assert page.evaluate('playMintScene().gameModeManager.activeMode.finishDistance === null')
    assert not page.get_by_label('Health', exact=False).count()
    assert page.goto(audio['ORIGIN'] + '/').ok
    launch(page, 'runner', 'lava', progression={'levels': 3})
    audio['grounded'](page)
    page.get_by_role('button', name='Jump').tap()
    wait(page, 'playMintScene().player.body.velocity.y < -40')
    page.evaluate('window.firstPlayerTexture = playMintScene().player.texture')
    for stage in range(1, 4):
        page.get_by_text(f'Level {stage} / 3', exact=True).wait_for()
        assert page.evaluate('playMintScene().player.texture === window.firstPlayerTexture')
        page.evaluate("""() => {
          const s = playMintScene(), runner = s.gameModeManager.activeMode;
          runner.distance = runner.finishDistance - 175;
        }""")
        wait(page, 'playMintScene().gameModeManager.activeMode.finishMarker')
        if stage < 3:
            page.get_by_text(f'Level {stage} complete', exact=True).wait_for()
    wait(page, 'playMintScene().hasWon')
    print('PASS mobile Runner endless and three finite finishes, jump, completion HUD and reused texture')


def quest(page, _files):
    launch(page, 'platformer', 'ice', progression={'levels': 3}, actionEnemyCount=0,
           actionProjectileEnabled=True, worldWidth=3400)
    audio['grounded'](page)
    page.keyboard.press('KeyG')
    audio['music'](page)
    page.evaluate("""() => {
      const s = playMintScene();
      window.questTexture = s.player.texture;
      s.damagePlayer();
      s.score = 91;
    }""")
    layouts = []
    for stage in range(1, 4):
        page.get_by_text(f'Level {stage} / 3', exact=True).wait_for()
        page.get_by_label('Health 2 of 3', exact=True).wait_for()
        assert page.evaluate('playMintScene().player.texture === questTexture')
        assert page.evaluate('playMintScene().score') >= 91
        layouts.append(page.evaluate("""() => playMintScene().gameModeManager.activeMode.platforms
          .getChildren().map(({ x, y }) => [x, y])"""))
        page.evaluate("""() => {
          const s = playMintScene(), mode = s.gameModeManager.activeMode;
          if (mode.enemies.countActive(true)) throw Error('ordinary enemies must stay at zero');
          if (s.progress.stage === s.progress.levels) s.damageImmune = true;
          s.player.body.reset(mode.winZone.x, mode.winZone.y);
        }""")
    assert layouts[0] != layouts[1] != layouts[2]
    bar = page.get_by_role('progressbar', name='Guardian')
    assert bar.get_attribute('max') == '9'
    assert not page.evaluate('playMintScene().hasWon')
    wait(page, "['windup', 'charge', 'recover'].includes(playMintScene().gameModeManager.activeMode.bossPhase)")
    audio['grounded'](page)
    # Exercise both real desktop input paths with the boss in range on the floor.
    position_boss = """() => {
      const s = playMintScene(), mode = s.gameModeManager.activeMode;
      mode.bossPhase = 'recover';
      mode.bossAt = Infinity;
      mode.boss.body.reset(s.player.x + 74, s.LOGICAL_FLOOR_Y - mode.boss.displayHeight / 2);
      s.player.setFlipX(false);
    }"""
    page.evaluate(position_boss)
    page.keyboard.press('KeyF')
    audio['hear'](page, 'questShot')
    wait(page, 'playMintScene().gameModeManager.activeMode.boss.health === 8')
    page.evaluate(position_boss)
    page.keyboard.press('KeyE')
    audio['hear'](page, 'melee')
    wait(page, 'playMintScene().gameModeManager.activeMode.boss.health === 7')
    page.evaluate("""() => {
      const mode = playMintScene().gameModeManager.activeMode;
      while (mode.boss.health > 0) mode.damageEnemy(mode.boss);
    }""")
    wait(page, 'playMintScene().hasWon')
    audio['hear'](page, 'victory')
    print('PASS Action Quest layout variation, three levels, carried health/score, Guardian and independent attacks')


def arena(page, files):
    launch(page, 'shooter', 'forest', progression={'levels': 3}, worldWidth=1100, worldHeight=850,
           shooterWaveCount=3, shooterEnemiesPerWave=1, shooterEdge='wall', shooterHazard='none',
           shooterFireRate=200, shooterFireRange=550, shooterProjectileSpeed=900, shooterEnemySpeed=40)
    page.keyboard.press('KeyG')
    audio['combat_music'](page, files)
    page.evaluate('playMintScene().damagePlayer()')
    for stage in range(1, 4):
        page.get_by_text(f'Stage {stage} / 3', exact=True).wait_for()
        page.get_by_label('Health 2 of 3', exact=True).wait_for()
        assert page.evaluate('playMintScene().gameModeManager.activeMode.currentWave') == stage
        page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          for (const enemy of m.enemies.getChildren().slice()) m.damageEnemy(Object.assign(enemy, { health: 1 }));
        }""")
    bar = page.get_by_role('progressbar', name='Arena Champion')
    assert bar.get_attribute('max') == '20'
    assert not page.evaluate('playMintScene().hasWon')
    assert audio['count'](page, 'arenaShot') == 0
    wait(page, 'playMintScene().gameModeManager.activeMode.boss.releaseAt > 0')
    wait(page, 'playMintScene().gameModeManager.activeMode.boss.projectiles.countActive(true) > 0')
    wait(page, 'playMintScene().progress.hearts === 1')
    page.evaluate("""() => {
      const s = playMintScene(), mode = s.gameModeManager.activeMode;
      const boss = mode.boss;
      for (let i = 0; i < 2; i++) {
        const bolt = boss.projectiles.get().setTexture('arena-boss-bolt');
        const { x, y } = s.player.body.center;
        bolt.fireAt(x, y, x + 1, y, 0);
        // Same collision handler as the real bolts above, during immunity.
        boss.impact(bolt, true);
      }
      boss.finish();
      // Use a clear firing lane after the live attack. This measures standard
      // shot damage without making a randomized dodge or cover check decide it.
      const { x, y } = boss.spawnPoint();
      boss.fighter.body.reset(x, y);
      boss.update = () => {};
    }""")
    page.get_by_label('Health 1 of 3', exact=True).wait_for()
    for left in range(19, -1, -1):
        wait(page, 'playMintScene().gameModeManager.activeMode.fireCooldown <= 0')
        page.keyboard.press('KeyF')
        page.wait_for_function('hp => playMintScene().gameModeManager.activeMode.boss.fighter.health === hp', arg=left)
    wait(page, 'playMintScene().hasWon')
    assert audio['count'](page, 'arenaShot') == 20
    audio['hear'](page, 'victory')
    print('PASS Arena three stages, 20 aimed manual shots, telegraphed bolts, one-heart damage and final victory')


if __name__ == '__main__':
    with audio['sync_playwright']() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--autoplay-policy=user-gesture-required'])
        for scenario, mobile in [(health, False), (runner, True), (quest, False), (arena, False)]:
            context, page, attempts, files, errors = audio['isolation'](browser, mobile)
            try:
                scenario(page, files)
                assert not attempts, attempts
                assert not errors, errors
            finally:
                context.close()
        browser.close()
