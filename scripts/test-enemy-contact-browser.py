"""Exercise real Arcade hitboxes and melee spacing with provider traffic blocked."""
import runpy
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).parent
audio = runpy.run_path(str(root / 'test-audio-lite-browser.py'))
boss = runpy.run_path(str(root / 'test-contextual-bosses-browser.py'))
wait = audio['wait']
origin = audio['ORIGIN']


def load_quality(page):
    assert page.goto(f'{origin}/visual-quality-review?mode=quest&look=after').ok
    audio['enter'](page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode?.requiredEnemies?.size')
    page.evaluate(boss['PROBE'])


def fight_at_range(page, role, elevated=False):
    load_quality(page)
    page.evaluate("""([role, elevated]) => {
      const s = playMintScene(), m = bossScene(), p = s.player;
      const e = [...m.requiredEnemies].find(e => e.encounter.role === role);
      const lane = m.questPursuit.reachableLanes.find(l => l.right - l.left >= (elevated ? 104 : 490) &&
        (elevated ? !m.floorBodies.includes(l.support) : m.floorBodies.includes(l.support)));
      if (!e || !lane) throw Error('missing test lane or enemy');
      for (const other of [...m.requiredEnemies]) if (other !== e) other.destroy();
      const pFoot = p.body.bottom - p.y, eFoot = e.body.bottom - e.y;
      p.body.reset(lane.left + (elevated ? 25 : 85), lane.y - pFoot);
      const enemyOffset = role === 'ranged' ? 294 : elevated ? Math.min(127, lane.right - lane.left - 13) : 184;
      e.body.reset(lane.left + enemyOffset, lane.y - eFoot);
      e.encounter.wait = 12000;
      e.pursuit.rethink = 0;
      window.testEnemy = e;
    }""", [role, elevated])
    if role == 'ranged':
        page.wait_for_timeout(450)
        assert page.evaluate('Math.abs(testEnemy.body.center.x - playMintScene().player.body.center.x) > 140')
        print('PASS archer holds ranged distance', flush=True)
        return
    gap = """Math.abs(testEnemy.body.center.x - playMintScene().player.body.center.x)
             - (testEnemy.body.width + playMintScene().player.body.width) / 2"""
    wait(page, f'({gap}) >= 2 && ({gap}) <= 14 && Math.abs(testEnemy.body.velocity.x) < 3')
    assert page.evaluate('testEnemy.flipX && playMintScene().progress.hearts === 3')
    initial = page.evaluate('testEnemy.x')
    page.wait_for_timeout(250)
    assert abs(page.evaluate('testEnemy.x') - initial) <= 5
    if not elevated:
        page.evaluate('playMintScene().player.body.reset(playMintScene().player.x - 42, playMintScene().player.y)')
        wait(page, f'({gap}) >= 2 && ({gap}) <= 14 && Math.abs(testEnemy.body.velocity.x) < 3')
        assert page.evaluate('testEnemy.x') < initial - 25
    page.evaluate('testEnemy.encounter.wait = 0')
    wait(page, 'testEnemy.encounter.aim !== null')
    wait(page, 'playMintScene().progress.hearts === 2')
    assert page.evaluate(gap) > 0
    print(f'PASS {role} maintains separation, telegraphs and hits from {"elevated" if elevated else "ground"} range', flush=True)


def overlap_checks(page, mode, tier, touch):
    if mode == 'quest':
        load_quality(page)
        page.evaluate("""() => {
          const s = playMintScene(), m = bossScene();
          window.testEnemy = [...m.requiredEnemies].find(e => e.encounter.role === 'heavy');
          for (const e of [...m.requiredEnemies]) if (e !== testEnemy) e.destroy();
          testEnemy.encounter.wait = 90000;
          testEnemy.body.moves = false;
        }""")
    else:
        boss['preview'](page, 'robot', full=False, tier=tier)
        wait(page, 'bossScene().enemies.countActive(true) > 0')
        page.evaluate("""() => {
          const m = bossScene();
          window.testEnemy = m.enemies.getChildren().find(e => e.active && e.encounter);
          testEnemy.encounter.wait = 90000;
          testEnemy.body.moves = false;
        }""")
    hearts = page.evaluate('playMintScene().progress.hearts')
    assert hearts >= 3
    page.evaluate("""() => {
      const s = playMintScene(), p = s.player, e = testEnemy;
      window.start = { x: e.x, y: e.y };
      window.touchEnemy = (actor) => {
        const { center } = p.body;
        actor.body.reset(actor.x + center.x - actor.body.center.x, actor.y + center.y - actor.body.center.y);
      };
      // Visible art can extend past the collider. Leave two actual body
      // units of separation and check that nearby artwork cannot damage.
      const shift = (p.body.width + e.body.width) / 2 + 2;
      e.body.reset(e.x + p.body.center.x + shift - e.body.center.x, e.y + p.body.center.y - e.body.center.y);
    }""")
    page.wait_for_timeout(100)
    assert page.evaluate('playMintScene().progress.hearts') == hearts
    page.evaluate('touchEnemy(testEnemy)')
    wait(page, f'playMintScene().progress.hearts === {hearts - 1}')
    wait(page, '!playMintScene().damageImmune')
    assert page.evaluate('playMintScene().progress.hearts') == hearts - 1
    page.evaluate('testEnemy.body.reset(start.x, start.y)')
    wait(page, '!playMintScene().enemyContacts.previous.has(testEnemy)')
    page.evaluate('touchEnemy(testEnemy)')
    wait(page, f'playMintScene().progress.hearts === {hearts - 2}')
    if touch:
        assert page.get_by_label(f'Health {hearts - 2} of {hearts}', exact=True).is_visible()
    print(f'PASS {mode} ordinary body contact, transparent-margin miss, immunity and one hit per re-entry', flush=True)


def boss_damage(page, fixture, touch, tier):
    boss['preview'](page, fixture, tier=tier)
    if fixture == 'champion':
        page.evaluate("""() => {
          const s = playMintScene(), m = bossScene();
          for (const e of [...m.requiredEnemies]) while (e.health > 0) m.damageEnemy(e);
          s.player.body.reset(m.winZone.x, m.winZone.y + 43);
        }""")
    else:
        wait(page, 'bossScene().enemies.countActive(true) > 0')
        page.evaluate("""() => {
          const m = bossScene();
          for (const e of m.enemies.getChildren().slice()) while (e.health > 0) m.damageEnemy(e);
        }""")
    wait(page, 'bossCombat()')
    health = page.evaluate('playMintScene().progress.hearts')
    page.evaluate("""() => {
      const s = playMintScene(), b = bossCombat();
      b.setPhase('recover'); b.remaining = 60000; b.fighter.body.moves = false;
      const p = s.player;
      const c = p.body.center;
      s.loot.spawn('shield', c.x, c.y);
      window.bossHome = [b.fighter.x, b.fighter.y];
      window.bumpBoss = () => {
        const e = b.fighter, c = p.body.center;
        e.body.reset(e.x + c.x - e.body.center.x, e.y + c.y - e.body.center.y);
      };
    }""")
    wait(page, "playMintScene().loot.has('shield')")
    page.evaluate("""() => {
      const b = bossCombat();
      if (b.profile.verified.id === 'champion') {
        b.pattern = 'charge'; b.facing = -1; b.setPhase('attack'); b.remaining = 450;
      }
      bumpBoss();
    }""")
    wait(page, "!playMintScene().loot.has('shield') && playMintScene().damageImmune")
    wait(page, '!playMintScene().damageImmune')
    assert page.evaluate('playMintScene().progress.hearts') == health
    page.evaluate('bossCombat().fighter.body.reset(...bossHome)')
    wait(page, '!playMintScene().enemyContacts.previous.has(bossCombat().fighter)')
    page.evaluate('bumpBoss()')
    wait(page, f'playMintScene().progress.hearts === {max(0, health - 2)}')
    if health <= 2:
        wait(page, 'playMintScene().isGameOver')
        button = page.get_by_role('button', name='Play Again')
        (button.tap if touch else button.click)()
        wait(page, f'playMintScene()?.player?.body && playMintScene().progress.hearts === {health} && !playMintScene().isGameOver')
    else:
        wait(page, '!playMintScene().damageImmune')
        assert page.evaluate('playMintScene().progress.hearts') == health - 2
    print(f'PASS {fixture} complete shield absorption and two-heart contact on {tier}', flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        checks = [
            (False, lambda p: fight_at_range(p, 'chaser')),
            (True, lambda p: fight_at_range(p, 'heavy', elevated=True)),
            (False, lambda p: fight_at_range(p, 'ranged')),
            (False, lambda p: overlap_checks(p, 'quest', 'normal', False)),
            (True, lambda p: overlap_checks(p, 'arena', 'easy', True)),
            (False, lambda p: boss_damage(p, 'robot', False, 'easy')),
            (True, lambda p: boss_damage(p, 'champion', True, 'normal')),
            (False, lambda p: boss_damage(p, 'robot', False, 'hard')),
            (True, lambda p: boss_damage(p, 'robot', True, 'ultra')),
        ]
        for touch, check in checks:
            context, page, attempts, _, errors = audio['isolation'](browser, mobile=touch)
            check(page)
            assert not attempts, attempts
            assert not errors, errors
            context.close()
