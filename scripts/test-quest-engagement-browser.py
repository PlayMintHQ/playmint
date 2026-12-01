"""Measure multi-attack Quest engagement in the real Phaser loop."""
import runpy
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']


def fight(page, difficulty, role, touch, escape=False):
    audio['launch'](page, 'platformer', 'forest', worldWidth=3800, layoutSeed='steady-combat',
                    difficulty=difficulty, progression={'levels': 3}, actionEnemyCount=6,
                    actionWalkSpeed=420, actionGravity=1500, actionJumpHeight=650,
                    questEncounters={'version': 1},
                    encounterRoster={'version': 1, 'artworkId': 'medieval-quest'})
    page.evaluate("""role => {
      const scene = playMintScene(), mode = scene.gameModeManager.activeMode;
      const player = scene.player;
      const enemy = [...mode.requiredEnemies].find(actor => actor.encounter.role === role);
      const ground = mode.questPursuit.reachableLanes.filter(l => mode.floorBodies.includes(l.support));
      const lane = ground.find(l => l.left < 1000 && l.right - l.left >= 340);
      if (!enemy || !lane) throw Error(JSON.stringify({
        roles: [...mode.requiredEnemies].map(e => e.encounter.role),
        ground: ground.map(({ left, right }) => [left, right])
      }));
      for (const other of [...mode.requiredEnemies]) if (other !== enemy) other.destroy();
      const pFoot = player.body.bottom - player.y;
      const eFoot = enemy.body.bottom - enemy.y;
      const left = lane.left + 60;
      player.body.reset(left, lane.y - pFoot);
      enemy.body.reset(left + (role === 'ranged' ? 209 : 103), lane.y - eFoot);
      enemy.encounter.wait = 0;
      enemy.pursuit.engagement = { active: false, expiresAt: 0 };
      enemy.pursuit.rethink = 0;
      // These cases measure the real release cadence. Damage, shield and
      // contact behavior are covered separately without this observation aid.
      scene.damageImmune = true;
      window.engagementProbe = { enemy, player, floor: lane.y - pFoot, releases: [], alerts: 0 };
      const popText = scene.fx.popText.bind(scene.fx);
      scene.fx.popText = (...args) => {
        if (args[2] === 'Alerted') engagementProbe.alerts++;
        return popText(...args);
      };
      scene.events.on('postupdate', () => {
        if (enemy.encounter.justAttacked) {
          engagementProbe.releases.push(enemy.pursuit.clock);
          engagementProbe.cooldown = enemy.encounter.wait;
        }
      });
    }""", role)
    wait(page, 'engagementProbe.releases.length > 0')
    original = page.evaluate('engagementProbe.player.x')
    if escape:
        # Loss lasts beyond the old 1,950 ms memory, but within the new grace.
        page.evaluate('engagementProbe.player.body.reset(3650, engagementProbe.floor)')
        page.wait_for_function('t => engagementProbe.enemy.pursuit.clock - t >= 2300',
                               arg=page.evaluate('engagementProbe.enemy.pursuit.clock'))
        assert page.evaluate('engagementProbe.enemy.pursuit.engagement.active && engagementProbe.alerts === 0')
        page.evaluate('x => engagementProbe.player.body.reset(x, engagementProbe.floor)', original)
    else:
        if touch:
            page.get_by_role('button', name='Jump', exact=True).tap()
        else:
            page.keyboard.press('Space')
        wait(page, 'engagementProbe.player.body.velocity.y < -100')
    page.wait_for_function('engagementProbe.releases.length >= 3', timeout=20000)
    measured = page.evaluate("""() => {
      const s = playMintScene();
      const { releases, alerts, enemy, player, cooldown } = engagementProbe;
      return { interval: releases[2] - releases[1], alerts, expected: cooldown, matching: Math.abs(enemy.body.center.x - player.body.center.x),
        hearts: s.progress.hearts };
    }""")
    assert measured['alerts'] == 0, measured
    assert measured['expected'] - 35 <= measured['interval'] <= measured['expected'] + 100, measured
    assert measured['hearts'] == {2: 5, 5: 3, 8: 2, 10: 1}[difficulty], measured
    if role == 'ranged':
        assert 128 <= measured['matching'] <= 335, measured
    if escape:
        page.evaluate('engagementProbe.player.body.reset(3650, engagementProbe.floor)')
        wait(page, '!engagementProbe.enemy.pursuit.engagement.active')
        wait(page, '!engagementProbe.enemy.pursuit.flight && (engagementProbe.enemy.body.blocked.down || engagementProbe.enemy.body.touching.down)')
        before = page.evaluate('engagementProbe.releases.length')
        page.evaluate("""() => {
          const { player, enemy } = engagementProbe;
          const { node } = enemy.pursuit;
          const side = enemy.x - node.left > node.right - enemy.x ? -1 : 1;
          const dx = (enemy.body.width + player.body.width) / 2 + 8;
          const x = enemy.body.center.x + side * dx - (player.body.center.x - player.x);
          const y = node.y - (player.body.bottom - player.y);
          player.body.reset(x, y);
          player.body.updateFromGameObject();
        }""")
        wait(page, 'engagementProbe.enemy.pursuit.engagement.active')
        wait(page, f'engagementProbe.releases.length > {before}')
        assert page.evaluate('engagementProbe.alerts') == 0
    print(f'PASS {role}, difficulty {difficulty}, {touch=}: immediate attacks, no alerts and retained engagement'
          + (' with escape and genuine reacquisition' if escape else ''), flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        for difficulty, role, touch, escape in [
            (2, 'chaser', False, False), (5, 'ranged', True, False),
            (8, 'heavy', False, False), (10, 'chaser', True, True),
        ]:
            context, page, attempts, _, errors = audio['isolation'](browser, mobile=touch)
            fight(page, difficulty, role, touch, escape)
            assert not attempts, attempts
            assert not errors, errors
            context.close()
