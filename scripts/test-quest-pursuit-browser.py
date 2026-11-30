"""Use native Arcade Physics to check cross-platform pursuit and encounter gates."""
import runpy
import shutil
from pathlib import Path

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']


def review(page):
    assert page.goto(f'{audio["ORIGIN"]}/enemy-review?mode=quest', wait_until='domcontentloaded').ok
    audio['enter'](page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode?.gateOpen === false')


def follow(page):
    review(page)
    # Position the target on a valid higher support. Only the player is seeded.
    # The enemy must find a route, launch under its own velocity and land.
    surfaces = page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      const e = m.enemies.getChildren().find(e => e.encounter.role === 'chaser'), p = s.player;
      const higher = e.pursuit.home.edges.find(({to}) => to.y < e.pursuit.home.y);
      if (!higher) return null;
      p.body.reset(higher.end, higher.to.y - (p.body.bottom - p.y));
      window.chaser = e;
      window.destination = higher.to;
      return [e.pursuit.home.y, higher.to.y];
    }""")
    assert surfaces and surfaces[1] < surfaces[0], surfaces
    wait(page, 'window.chaser.pursuit.flight && window.chaser.body.velocity.y < -100')
    wait(page, """() => Math.abs(chaser.body.bottom - destination.y) < 3 &&
      (chaser.body.blocked.down || chaser.body.touching.down) &&
      chaser.x > destination.left - 4 && chaser.x < destination.right + 4""")
    print('PASS melee enemy detected the player, jumped and landed on a real platform', flush=True)


def campaign(page):
    review(page)
    for stage in range(1, 4):
        page.get_by_text(f'Level {stage} / 3', exact=True).wait_for()
        wait(page, 'playMintScene().gameModeManager.activeMode.requiredEnemies?.size === 3')
        page.get_by_text('3 enemies left', exact=True).wait_for()
        result = page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          const ground = [...m.requiredEnemies].filter(e => e.pursuit.home?.y === s.floor.body.top).length;
          s.player.body.reset(m.winZone.x, m.winZone.y);
          return ground;
        }""")
        assert 0 < result < 3, result
        page.wait_for_timeout(150)
        assert not page.evaluate('playMintScene().stageComplete || playMintScene().gameModeManager.activeMode.boss')
        # Confirm both ordinary combat and valid inactive removals update the HUD.
        page.evaluate("""() => {
          const m = playMintScene().gameModeManager.activeMode;
          const [enemy, other] = [...m.requiredEnemies];
          while(enemy.health > 0) m.damageEnemy(enemy);
          other.disableBody(true, true);
        }""")
        page.get_by_text('1 enemies left', exact=True).wait_for()
        page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          [...m.requiredEnemies][0].destroy();
          s.player.body.reset(m.winZone.x, m.winZone.y);
        }""")
    page.get_by_role('progressbar', name='Guardian').wait_for()
    assert not page.evaluate('playMintScene().hasWon')
    page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      while(m.boss.health > 0) m.damageEnemy(m.boss);
    }""")
    page.get_by_role('button', name='Play Again').wait_for()
    print('PASS ground and platform spawns, three locked gates, inactive removals and Guardian victory', flush=True)


def zero_and_legacy(page):
    audio['launch'](page, 'platformer', 'forest', actionEnemyCount=0, progression={'levels': 3},
                    questEncounters={'version': 1})
    page.get_by_text('Exit open', exact=True).wait_for()
    assert page.goto(audio['ORIGIN'] + '/').ok
    audio['launch'](page, 'platformer', 'forest', actionEnemyCount=2, progression={'levels': 3})
    assert page.evaluate('!playMintScene().gameModeManager.activeMode.requiredEnemies')
    print('PASS zero-enemy exit and legacy opt-out', flush=True)


if __name__ == '__main__':
    with audio['sync_playwright']() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', '--disable-webgl'])
        for mobile in (False, True):
            context, page, attempts, _, errors = audio['isolation'](browser, mobile)
            try:
                follow(page)
                campaign(page)
                zero_and_legacy(page)
                assert not attempts, attempts
                assert not errors, errors
            finally:
                context.close()
