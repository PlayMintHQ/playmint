"""Exercise both approved local encounters in Phaser with paid routes blocked."""
import os
import runpy
import shutil
from pathlib import Path

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']
tiers = [('easy', 5), ('normal', 3), ('hard', 2), ('ultra', 1)]
screenshots = os.environ.get('PLAYMINT_ENEMY_SCREENSHOTS')

SNAPSHOT = """() => {
  const s = playMintScene(), m = s.gameModeManager.activeMode;
  return m.enemies.getChildren().filter(e => e.active).map(e => ({
    role: e.encounter?.role, texture: e.texture.key, hp: e.health,
    safe: m.platforms
      ? Math.abs(e.body.bottom - e.patrolLane.y) <= 3
        && e.x >= e.patrolLane.left - 2 && e.x <= e.patrolLane.right + 2
        && !m.solidBodies.some(b => e.body.left < b.right && e.body.right > b.left
          && e.body.top < b.bottom && e.body.bottom > b.top + 2)
      : Math.hypot(e.x - s.player.x, e.y - s.player.y) > 130
        && m.enemyCombat.clearLine(e.body.center, e.body.center, 23),
  }));
}"""

POSITION_LANE = """() => {
  const s = playMintScene(), m = s.gameModeManager.activeMode;
  const ranged = m.enemies.getChildren().find(e => e.encounter?.role === 'ranged');
  const from = ranged.body.center;
  const p = s.player;
  for (const enemy of m.enemies.getChildren()) {
    enemy.encounter.wait = enemy === ranged ? 0 : Infinity;
    enemy.encounter.aim = null;
  }
  m.enemyCombat.clear();
  const points = m.platforms
    ? [195, -195, 215, -215, 240, -240, 265, -265].map(dx =>
        [from.x + dx, s.floor.body.top - (p.body.bottom - p.y)])
    : Array.from({length: 16}, (_, i) => {
        const angle = i * Math.PI / 8;
        return [from.x + 212 * Math.cos(angle), from.y + 212 * Math.sin(angle)];
      });
  for (const [x, y] of points) {
    if (x < 50 || x > m.worldWidth - 50 || y < 50 || (!m.platforms && y > m.worldHeight - 50)) continue;
    p.body.reset(x, y);
    if (!m.enemyCombat.clearLine(ranged.body.center, p.body.center, 7)) continue;
    if (m.enemyCombat.solids().some(b => p.body.left < b.x + b.width &&
        p.body.right > b.x && p.body.top < b.y + b.height && p.body.bottom > b.y + 2)) continue;
    m.enemyCombat.beginFrame(m.enemies.getChildren());
    return m.enemyCombat.update(ranged, 0);
  }
  return false;
}"""

CLEAR_ENEMIES = """() => {
  const m = playMintScene().gameModeManager.activeMode;
  for (const enemy of m.enemies.getChildren().slice()) {
    while (enemy.health > 0) m.damageEnemy(enemy);
  }
}"""


def open_encounter(page, mode, tier):
    url = f'{audio["ORIGIN"]}/enemy-review?mode={mode}&difficulty={tier}'
    assert page.goto(url, wait_until='domcontentloaded').ok
    audio['enter'](page)
    wait(page, 'playMintScene()?.gameModeManager?.activeMode?.enemyCombat')
    wait(page, 'playMintScene().gameModeManager.activeMode.enemies.countActive(true) === 3')


def verify_cast(page):
    enemies = page.evaluate(SNAPSHOT)
    assert {item['role']: item['hp'] for item in enemies} == {'chaser': 3, 'ranged': 2, 'heavy': 5}, enemies
    assert len({item['texture'] for item in enemies}) == 3, enemies
    assert all(item['safe'] for item in enemies), enemies


def attack_controls(page, mode, touch):
    if mode == 'arena':
        assert audio['count'](page, 'arenaShot') == 0
        if touch:
            page.get_by_role('button', name='Fire', exact=True).tap()
        else:
            page.keyboard.press('KeyF')
        audio['hear'](page, 'arenaShot')
    else:
        if touch:
            page.get_by_role('button', name='Melee Attack', exact=True).tap()
            page.get_by_role('button', name='Shoot', exact=True).tap()
        else:
            page.keyboard.press('KeyE')
            page.keyboard.press('KeyF')
        audio['hear'](page, 'melee')
        audio['hear'](page, 'questShot')


def check_encounter(page, mode, tier, hearts, touch):
    open_encounter(page, mode, tier)
    page.get_by_label(f'Health {hearts} of {hearts}', exact=True).wait_for()
    verify_cast(page)
    audio_button = page.get_by_role('button', name='Audio settings')
    activate = audio_button.tap if touch else audio_button.click
    activate()
    activate()
    audio['music'](page)

    blocked = page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode, c = m.enemyCombat;
      const enemy = m.enemies.getChildren().find(e => e.encounter.role === 'ranged');
      const wall = c.solids().find(b => (b.top ?? b.y) < s.LOGICAL_FLOOR_Y) || c.solids()[0];
      const x = wall.x, y = wall.y + wall.height / 2;
      const original = { x: enemy.x, y: enemy.y };
      enemy.body.reset(x - 90, y);
      c.fire(enemy, { x: x + wall.width + 90, y });
      const safe = !c.shots.countActive(true);
      enemy.body.reset(original.x, original.y);
      return safe;
    }""")
    assert blocked
    assert page.evaluate(POSITION_LANE), 'Missing controlled line of sight'
    if mode == 'arena':
        wait(page, """() => playMintScene().gameModeManager.activeMode.enemies.getChildren()
            .some(e => e.encounter.role === 'ranged' && e.encounter.aim)""")
    wait(page, 'playMintScene().gameModeManager.activeMode.enemyCombat.shots.countActive(true) > 0')
    # The oldest pooled projectile is gameplay-owned. Wait for its real Arcade overlap.
    if hearts > 1:
        page.get_by_label(f'Health {hearts - 1} of {hearts}', exact=True).wait_for()
        assert page.evaluate("""() => {
          const s = playMintScene(), c = s.gameModeManager.activeMode.enemyCombat;
          const bolt = c.shots.get().setTexture(c.bolt);
          bolt.fireAt(s.player.x, s.player.y, s.player.x + 1, s.player.y, 1);
          c.impact(bolt, true);
          return s.progress.hearts === s.progress.maxHearts - 1;
        }""")
        attack_controls(page, mode, touch)
    else:
        again = page.get_by_role('button', name='Play Again', exact=True)
        again.wait_for()
        (again.tap if touch else again.click)()
        page.get_by_label('Health 1 of 1', exact=True).wait_for()
        verify_cast(page)
    print(f'PASS {mode} {tier} {"touch" if touch else "desktop"} cast, cover, ranged hit, hearts and input/retry', flush=True)


def campaign(page, mode, touch):
    open_encounter(page, mode, 'normal')
    for stage in range(1, 4):
        label = 'Level' if mode == 'quest' else 'Stage'
        page.get_by_text(f'{label} {stage} / 3', exact=True).wait_for()
        wait(page, """() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          return !s.stageComplete && m?.enemies?.countActive(true) === 3;
        }""")
        verify_cast(page)
        if screenshots and stage == 1:
            page.screenshot(path=str(Path(screenshots) / f'{mode}-{"touch" if touch else "desktop"}.png'))
        page.evaluate(CLEAR_ENEMIES)
        if mode == 'quest':
            page.evaluate("""() => {
              const s = playMintScene(), { winZone } = s.gameModeManager.activeMode;
              s.player.body.reset(winZone.x, winZone.y);
            }""")
    boss_name = 'Guardian' if mode == 'quest' else 'Arena Champion'
    page.get_by_role('progressbar', name=boss_name).wait_for()
    assert page.evaluate("""() => {
      const { boss } = playMintScene().gameModeManager.activeMode;
      const sprite = boss.fighter || boss;
      return sprite.active && !sprite.encounter && !sprite.texture.key.startsWith('encounter-');
    }""")
    page.evaluate(CLEAR_ENEMIES)
    page.get_by_role('button', name='Play Again', exact=True).wait_for()
    print(f'PASS {mode} three stages, enemy counts and original boss to final victory', flush=True)


def legacy(page):
    audio['launch'](page, 'platformer', 'forest', actionEnemyCount=1, progression={'levels': 3})
    assert page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      return !m.enemyCombat && m.enemies.getChildren().length === 1 &&
        m.enemies.getChildren().every(e => !e.encounter && e.texture.key === 'fox');
    }""")
    assert page.goto(audio['ORIGIN'] + '/').ok
    audio['launch'](page, 'platformer', 'forest', actionEnemyCount=0, progression={'levels': 3},
                    encounterRoster={'version': 1, 'artworkId': 'medieval-quest'})
    assert page.evaluate('playMintScene().gameModeManager.activeMode.enemies.countActive(true)') == 0
    audio['launch'](page, 'shooter', 'city', shooterEnemiesPerWave=2)
    assert page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      return !m.enemyCombat && m.enemies.getChildren().length === 2;
    }""")
    placement = runpy.run_path(str(Path(__file__).with_name('test-level-finish-browser.py')))
    placement['seed_cached_quest'](page, 'tall')
    audio['launch'](page, 'platformer', 'lava', gameId='placement-cached-quest', actionEnemyCount=1)
    wait(page, "playMintScene().gameModeManager.activeMode.enemies.getChildren()[0]?.texture.key === 'dyn_enemy'")
    assert page.evaluate('!playMintScene().gameModeManager.activeMode.enemyCombat')
    print('PASS existing shared configs, cached enemy artwork and the zero-enemy Quest setting', flush=True)


if __name__ == '__main__':
    if screenshots:
        Path(screenshots).mkdir(parents=True, exist_ok=True)
    with audio['sync_playwright']() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        for touch in (False, True):
            context, page, attempts, _, errors = audio['isolation'](browser, touch)
            try:
                for mode in ('quest', 'arena'):
                    for tier, hearts in tiers:
                        check_encounter(page, mode, tier, hearts, touch)
                    campaign(page, mode, touch)
                if not touch:
                    legacy(page)
                assert not attempts, attempts
                assert not errors, errors
            finally:
                context.close()
        browser.close()
