"""Measure Action Quest attack phases with real Phaser, local fixtures and no providers."""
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


def measure(page, role, difficulty, baseline, evidence=None):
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
      player.body.reset(left, lane.y - pFoot);
      enemy.body.reset(left + (role === 'ranged' ? 209 : 103), lane.y - eFoot);
      enemy.encounter.aim = null;
      enemy.encounter.wait = 650;
      enemy.encounter.swing = null;
      enemy.encounter.recovering = false;
      enemy.pursuit.engagement = { active: false, expiresAt: 0, alertUntil: 0 };
      enemy.pursuit.rethink = 0;
      // Keep the target alive solely to observe sustained real releases. Range,
      // attack warnings, collisions, recovery and pursuit use live game logic.
      scene.damageImmune = true;
      const probe = window.cadenceProbe = { enemy, player, floor: player.y, events: [],
        contact: 0, loss: 0, alerts: 0, lastAim: false, lastSwing: false, recovering: false };
      const at = () => Math.round(enemy.pursuit.clock);
      const popText = scene.fx.popText.bind(scene.fx);
      scene.fx.popText = (...args) => {
        if (args[2] === 'Alerted') {
          probe.alerts++;
          probe.events.push(['detection', at()]);
        }
        return popText(...args);
      };
      scene.events.on('postupdate', () => {
        const { encounter, pursuit } = enemy;
        const aim = Boolean(encounter.aim), swing = Boolean(encounter.swing);
        if (!pursuit.engagement.active) probe.loss++;
        if (scene.physics.world.intersects(enemy.body, player.body)) probe.contact++;
        if (!probe.lastAim && aim) probe.events.push(['windup', at()]);
        if (encounter.justAttacked) {
          probe.events.push(['attack', at()]);
          probe.recovering = true;
          if (!swing) probe.events.push(['attack-complete', at()]);
        } else if (probe.recovering && pursuit.state !== 'recovery') {
          probe.events.push(['recovery-complete', at()]);
          probe.recovering = false;
        }
        if (probe.lastSwing && !swing) probe.events.push(['attack-complete', at()]);
        probe.lastAim = aim;
        probe.lastSwing = swing;
      });
    }""", role)
    wait(page, "cadenceProbe.events.some(([type]) => type === 'windup')")
    if evidence:
        page.screenshot(path=str(evidence))
    page.wait_for_function("""() => {
      const { enemy, events } = cadenceProbe;
      const initial = events.find(([type]) => type === 'detection')?.[1];
      return initial !== undefined && enemy.pursuit.clock - initial >= 15000;
    }""", timeout=35000)
    sample = page.evaluate("""() => {
      const { enemy, player, events, alerts, contact, loss } = cadenceProbe;
      const initial = events.find(([type]) => type === 'detection')[1];
      return { duration: Math.round(enemy.pursuit.clock) - initial, alerts, contact, loss,
        hearts: playMintScene().progress.hearts,
        hpPreset: playMintScene().progress.maxHearts,
        gap: Math.round(Math.abs(enemy.body.center.x - player.body.center.x) -
          (enemy.body.width + player.body.width) / 2),
        events: events.map(([type, at]) => [type, at - initial]) };
    }""")
    events = sample['events']
    attacks = [at for event, at in events if event == 'attack']
    recoveries = [at for event, at in events if event == 'recovery-complete']
    completed = [at for event, at in events if event == 'attack-complete']
    assert sample['alerts'] == 1 and sample['loss'] == 0, sample
    assert sample['contact'] == 0 and sample['hearts'] == hearts[difficulty], sample
    assert len(attacks) >= 4 and len(recoveries) >= 4 and len(completed) >= 4, sample
    assert all(complete <= recovered for complete, recovered in zip(completed, recoveries)), sample
    cadence_ms = median([b - a for a, b in zip(attacks, attacks[1:])])
    if baseline:
        assert 2910 <= cadence_ms <= 2995, sample
    else:
        target = {2: 2200, 5: 1550, 8: 1345, 10: 1220}[difficulty] + {'chaser': 0, 'heavy': 220, 'ranged': 275}[role]
        assert target - 40 <= cadence_ms <= target + 110, (target, sample)
    sample.update(role=role, difficulty=difficulty, medianIntervalMs=cadence_ms)
    return sample


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--difficulty', type=int, default=5)
    parser.add_argument('--role', choices=roles)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--evidence', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        for role in [args.role] if args.role else roles:
            mobile = args.difficulty in {5, 10}
            context, page, attempts, _, errors = audio['isolation'](browser, mobile=mobile)
            sample = measure(page, role, args.difficulty, args.baseline, args.evidence)
            assert not attempts, attempts
            assert not errors, errors
            context.close()
            print(json.dumps(sample), flush=True)


if __name__ == '__main__':
    main()
