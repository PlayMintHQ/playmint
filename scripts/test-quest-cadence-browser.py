"""Measure immediate Action Quest attacks in Phaser with local fixtures and no providers."""
import argparse
import json
import runpy
import shutil
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']
roles = ('chaser', 'ranged', 'heavy')
hearts = {2: 5, 5: 3, 8: 2, 10: 1}


def measure(page, role, difficulty, evidence=None):
    if difficulty == 5:
        assert page.goto(audio['ORIGIN'] + '/visual-quality-review?mode=quest&look=after').ok
        audio['enter'](page)
        wait(page, 'playMintScene()?.gameModeManager?.activeMode?.requiredEnemies?.size')
    else:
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
      if (!enemy || !lane) throw Error('missing fixture combatant or ground lane');
      for (const other of [...mode.requiredEnemies]) if (other !== enemy) other.destroy();
      const pFoot = player.body.bottom - player.y;
      const eFoot = enemy.body.bottom - enemy.y;
      const left = lane.left + 60;
      const enemyCenterFromOrigin = enemy.body.center.x - enemy.x;
      player.body.reset(left, lane.y - pFoot);
      player.body.updateFromGameObject();
      const gap = role === 'ranged' ? 209 : player.body.halfWidth + enemy.body.halfWidth + 10;
      enemy.body.reset(player.body.center.x + gap - enemyCenterFromOrigin, lane.y - eFoot);
      enemy.body.updateFromGameObject();
      enemy.encounter.aim = null;
      if (enemy.encounter.wait > 0) throw Error('A fresh Quest enemy should be ready to attack');
      enemy.encounter.swing = null;
      enemy.pursuit.engagement = { active: false, expiresAt: 0 };
      enemy.pursuit.rethink = 0;
      // Keep the target alive for sustained observation. Real damage and
      // projectile impacts are tested separately without this observation aid.
      scene.damageImmune = true;
      const probe = window.cadenceProbe = { enemy, player, floor: player.y, events: [],
        contact: 0, alerts: 0, preparations: 0, swings: 0, shots: 0 };
      const at = () => Math.round(enemy.pursuit.clock);
      const popText = scene.fx.popText.bind(scene.fx);
      scene.fx.popText = (...args) => {
        if (args[2] === 'Alerted') probe.alerts++;
        return popText(...args);
      };
      const combat = mode.enemyCombat;
      for (const name of ['fillCircle', 'fillRoundedRect', 'fillRect', 'fillTriangle', 'lineBetween']) {
        const draw = combat.markers[name].bind(combat.markers);
        combat.markers[name] = (...args) => { probe.preparations++; return draw(...args); };
      }
      scene.events.on('postupdate', () => {
        const { encounter, pursuit } = enemy;
        if (probe.detection === undefined && pursuit.engagement.active) probe.detection = at();
        if (encounter.aim) probe.preparations++;
        if (scene.physics.world.intersects(enemy.body, player.body)) probe.contact++;
        if (encounter.justAttacked) {
          probe.events.push(at());
          if (encounter.swing) probe.swings++;
          if (combat.shots.getChildren().some(shot => shot.active && Math.abs(shot.body.velocity.x) > 100)) probe.shots++;
        }
      });
    }""", role)
    wait(page, 'cadenceProbe.events.length > 0')
    if evidence:
        page.screenshot(path=str(evidence))
    page.wait_for_function("""() => {
      const { enemy, detection } = cadenceProbe;
      return detection !== undefined && enemy.pursuit.clock - detection >= 15000;
    }""", timeout=35000)
    sample = page.evaluate("""() => {
      const { enemy, events, alerts, contact, detection, preparations, swings, shots } = cadenceProbe;
      return { duration: Math.round(enemy.pursuit.clock) - detection, alerts, contact, preparations, swings, shots,
        hearts: playMintScene().progress.hearts,
        attackTimes: events.map(at => at - detection) };
    }""")
    attacks = sample['attackTimes']
    assert sample['alerts'] == 0 and sample['preparations'] == 0, sample
    assert sample['contact'] == 0 and sample['hearts'] == hearts[difficulty], sample
    assert len(attacks) >= 10 and 0 <= attacks[0] <= 50, sample
    assert (sample['shots'] if role == 'ranged' else sample['swings']) == len(attacks), sample
    intervals = [b - a for a, b in zip(attacks, attacks[1:])]
    cadence_ms = median(intervals)
    target = {2: 1050, 5: 850, 8: 700, 10: 600}[difficulty] + {'chaser': 0, 'heavy': 100, 'ranged': 150}[role]
    assert min(intervals) >= target - 1 and target - 1 <= cadence_ms <= target + 55, (target, sample)
    sample.update(role=role, difficulty=difficulty, medianIntervalMs=cadence_ms)
    return sample


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--difficulty', type=int, default=5)
    parser.add_argument('--role', choices=roles)
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        for role in [args.role] if args.role else roles:
            mobile = args.difficulty in {5, 10}
            context, page, attempts, _, errors = audio['isolation'](browser, mobile=mobile)
            sample = measure(page, role, args.difficulty, args.evidence)
            assert not attempts, attempts
            assert not errors, errors
            context.close()
            print(json.dumps(sample), flush=True)


if __name__ == '__main__':
    main()
