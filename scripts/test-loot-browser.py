"""Play local Phaser and Web Audio fixtures with provider requests blocked."""
import runpy
import shutil
from pathlib import Path

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
wait = audio['wait']


def preview(page, mode, touch, files):
    assert page.goto(f'{audio["ORIGIN"]}/loot-review?mode={mode}', wait_until='domcontentloaded').ok
    button = page.get_by_role('button', name='Tap to Play', exact=True)
    button.wait_for()
    assert page.evaluate('audioProbe.contexts === 0 && !window.__PHASER_GAME')
    (button.tap if touch else button.click)()
    audio['music'](page)
    assert page.evaluate('audioProbe.contexts') == 1
    assert any(Path(url).name.startswith({'quest': 'forest', 'arena': 'combat', 'runner': 'volcanic'}[mode]) for url in files)
    assert not button.is_visible()
    print(f'PASS {mode} {"touch" if touch else "desktop"} entry starts music before any game control', flush=True)


def collect(page, kind, existing=False):
    picked = page.evaluate("""([kind, existing]) => {
      const s = playMintScene(), p = s.player, c = p.body.center;
      const item = existing ? s.loot.group.getChildren().find(i => i.active && i.lootType === kind)
        : s.loot.spawn(kind, c.x, c.y);
      if (!item) return false;
      p.body.reset(item.x + p.x - c.x, item.y + p.y - c.y);
      window.lastLoot = item;
      return true;
    }""", [kind, existing])
    assert picked, kind
    wait(page, 'window.lastLoot && !lastLoot.active')


def carry_and_pause(page, touch):
    def effect():
        return page.evaluate('playMintScene().loot.state.effects.weapon.ms')
    initial = effect()
    audio_button = page.get_by_role('button', name='Audio settings', exact=True)
    toggle = audio_button.tap if touch else audio_button.click
    toggle()
    wait(page, 'playMintScene().isGamePaused')
    before_pause = effect()
    assert before_pause <= initial
    page.wait_for_timeout(240)
    assert effect() == before_pause
    assert audio['loops'](page) == 0
    toggle()
    audio['music'](page)
    before_stage = effect()
    old_loops = page.evaluate('audioProbe.sounds.filter(x => x.loop).length')
    page.evaluate('playMintScene().completeStage()')
    wait(page, 'playMintScene()?.progress.stage === 2 && !playMintScene()?.stageComplete')
    assert before_stage >= effect() > before_stage - 600
    assert page.evaluate('audioProbe.sounds.filter(x => x.loop).length') == old_loops
    assert audio['loops'](page) == 1


def quest(page, touch, files):
    preview(page, 'quest', touch, files)
    collect(page, 'shield', existing=True)
    page.evaluate('playMintScene().damagePlayer()')
    assert page.evaluate('playMintScene().progress.hearts === 3 && !playMintScene().loot.has("shield")')
    # The next eligible hit is ordinary damage. Place the resulting drop
    # through the live enemy defeat path on its own walkable support.
    page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      s.damageImmune = false;
      s.damagePlayer();
      const enemy = [...m.requiredEnemies][0];
      while (enemy.health > 0) m.damageEnemy(enemy);
    }""")
    page.get_by_label('Health 2 of 3', exact=True).wait_for()
    assert page.evaluate('playMintScene().progress.enemiesRemaining === 2')
    collect(page, 'heart', existing=True)
    page.get_by_label('Health 3 of 3', exact=True).wait_for()
    # Full-health overlap cannot exceed the preset or waste the item.
    page.evaluate("""() => {
      const s = playMintScene(), c = s.player.body.center;
      window.fullHeart = s.loot.spawn('heart', c.x, c.y, 100);
    }""")
    wait(page, '!window.fullHeart.active')
    assert page.evaluate('playMintScene().progress.hearts') == 3
    collect(page, 'melee', existing=True)
    page.get_by_label('Active power-ups').wait_for()
    page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode, p = s.player;
      const e = m.enemies.create(p.x + 82, p.body.center.y, 'crate').setScale(.52);
      e.body.setAllowGravity(false);
      e.health = 6;
      p.setFlipX(false);
      window.weaponTarget = e;
    }""")
    if touch:
        page.get_by_role('button', name='Melee Attack', exact=True).tap()
    else:
        page.keyboard.press('KeyE')
    wait(page, 'window.weaponTarget.health === 4')
    assert audio['count'](page, 'questShot') == 0
    carry_and_pause(page, touch)
    page.evaluate("""() => {playMintScene().loot.state.effects.weapon.ms = 55}""")
    wait(page, '!playMintScene().loot.has("melee")')
    assert not page.get_by_label('Active power-ups').is_visible()
    print('PASS Quest pickup, health cap, shield, melee-only damage, pause, carry and expiry', flush=True)


def fire(page, touch):
    if touch:
        page.get_by_role('button', name='Fire', exact=True).tap()
    else:
        page.keyboard.press('KeyF')


def arena(page, touch, files):
    preview(page, 'arena', touch, files)
    collect(page, 'shield', existing=True)
    page.evaluate('playMintScene().damagePlayer()')
    assert page.evaluate('playMintScene().progress.hearts === 3 && !playMintScene().loot.has("shield")')
    page.evaluate('playMintScene().damageImmune = false; playMintScene().damagePlayer()')
    collect(page, 'heart', existing=True)
    page.get_by_label('Health 3 of 3', exact=True).wait_for()
    collect(page, 'triple', existing=True)
    assert audio['count'](page, 'arenaShot') == 0
    fire(page, touch)
    wait(page, """() => playMintScene().gameModeManager.activeMode.projectiles.getChildren()
      .filter(p=>p.active).length === 3""")
    assert page.evaluate("""() => new Set(playMintScene().gameModeManager.activeMode.projectiles.getChildren()
      .filter(p=>p.active).map(p=>p.rotation.toFixed(2))).size === 3""")
    collect(page, 'rapid', existing=True)
    assert page.evaluate('playMintScene().loot.hud.filter(i => i.type !== "shield").length === 1')
    page.evaluate('playMintScene().gameModeManager.activeMode.fireCooldown = 0')
    fire(page, touch)
    wait(page, """() => {
      const m = playMintScene().gameModeManager.activeMode;
      return m.fireCooldown > 0 && m.fireCooldown <= m.fireRate * .60 + .01;
    }""")
    collect(page, 'pierce', existing=True)
    page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      m.fireCooldown = 0;
      for (const p of m.projectiles.getChildren()) p.deactivate();
      for (const e of m.enemies.getChildren().slice()) e.destroy();
      s.player.body.reset(m.worldWidth / 2, m.worldHeight / 2);
      window.pierceTargets = [70, 116, 164].map(dx => {
        const e = m.createEnemy(s.player.x + dx, s.player.y);
        e.body.moves = false;
        e.health = 9;
        return e;
      });
    }""")
    wait(page, 'playMintScene().gameModeManager.activeMode.lockedTarget === pierceTargets[0]')
    fire(page, touch)
    wait(page, 'pierceTargets.every(e=>e.health === 8)')
    assert page.evaluate('pierceTargets.every(e=>e.health === 8)')
    page.evaluate('playMintScene().loot.state.effects.weapon.ms = 55')
    wait(page, '!playMintScene().loot.has("pierce")')
    assert not page.get_by_label('Active power-ups').is_visible()
    page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      m.currentWave = m.waveCount;
      for (const e of m.enemies.getChildren().slice()) e.destroy();
      m.clearWave();
      m.boss.update = () => {};
    }""")
    collect(page, 'triple')
    health = page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      const boss = m.boss.fighter;
      s.player.body.reset(m.worldWidth / 2, m.worldHeight / 2);
      boss.body.reset(s.player.x + 70, s.player.y);
      boss.body.moves = false;
      m.fireCooldown = 0;
      for (const p of m.projectiles.getChildren()) p.deactivate();
      return boss.health;
    }""")
    fire(page, touch)
    page.wait_for_function('hp => playMintScene().gameModeManager.activeMode.boss.fighter.health === hp', arg=health - 1)
    page.wait_for_timeout(240)
    assert page.evaluate('playMintScene().gameModeManager.activeMode.boss.fighter.health') == health - 1
    print('PASS Arena shield, health, manual spread, rapid cooldown and one hit per piercing target', flush=True)


def runner(page, touch, files):
    preview(page, 'runner', touch, files)
    audio['grounded'](page)
    page.evaluate('playMintScene().gameModeManager.activeMode.obstacleTimer.paused = true')
    collect(page, 'double')
    old = page.evaluate('playMintScene().score')
    collect(page, 'gem')
    assert page.evaluate('playMintScene().score') >= old + 200
    collect(page, 'magnet')
    page.evaluate("""() => {
      const s = playMintScene(), c = s.player.body.center;
      const m = s.gameModeManager.activeMode;
      window.magnetCoin = m.coins.create(c.x + 85, c.y - 67, 'coin');
      magnetCoin.body.setAllowGravity(false);
    }""")
    wait(page, 'magnetCoin.body.velocity.y > 50 || !magnetCoin.active')
    old = page.evaluate('playMintScene().score')
    wait(page, '!magnetCoin.active')
    assert page.evaluate('playMintScene().score') >= old + 50
    before = page.evaluate('playMintScene().loot.state.effects.magnet.ms')
    page.evaluate('playMintScene().completeStage()')
    wait(page, 'playMintScene()?.progress.stage === 2 && !playMintScene().stageComplete')
    assert before >= page.evaluate('playMintScene().loot.state.effects.magnet.ms') > before - 600
    assert page.evaluate('audioProbe.sounds.filter(s => s.loop).length') == 1
    audio['grounded'](page)
    page.evaluate('playMintScene().gameModeManager.activeMode.obstacleTimer.paused = true')
    collect(page, 'shield')
    page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      s._createTime = -2000;
      m.obstacles.create(s.player.body.center.x, s.player.body.center.y, 'crate').body.setAllowGravity(false);
    }""")
    wait(page, '!playMintScene().loot.has("shield")')
    assert not page.evaluate('playMintScene().isGameOver')
    audio['grounded'](page)
    collect(page, 'shield')
    page.evaluate("""() => {
      const m = playMintScene().gameModeManager.activeMode;
      m.distance = m.terrain.gaps[0].left - 40;
    }""")
    wait(page, 'playMintScene().isGameOver')
    cause = page.evaluate('playMintScene().deathCause')
    assert cause == 'burn', cause
    again = page.get_by_role('button', name='Play Again', exact=True)
    (again.tap if touch else again.click)()
    wait(page, 'playMintScene()?.loot && !playMintScene().isGameOver && !playMintScene().loot.hud.length')
    audio['music'](page)
    print('PASS Runner magnet motion, double coin and gem scores, obstacle shield, lethal lava and clean retry', flush=True)


def quick_start(page, mode, touch):
    page.add_init_script("localStorage.setItem('PM_FORCE_CACHE','1')")
    assert page.goto(f'{audio["ORIGIN"]}/create').ok
    button = page.get_by_role('button', name=mode, exact=False).first
    press = button.tap if touch else button.click
    press()
    start = page.get_by_role('button', name='Play a Quick Start world', exact=True)
    (start.tap if touch else start.click)()
    wait(page, 'audioProbe.contexts === 1')
    page.wait_for_function('playMintScene()?.loot && !window.__GAME_IS_TRANSITIONING', timeout=30000)
    audio['music'](page)
    assert not page.get_by_role('button', name='Tap to Play').is_visible()
    print(f'PASS {mode} guest Quick Start starts music from its original Play gesture', flush=True)


def cached_quest(page):
    fixture = runpy.run_path(str(Path(__file__).with_name('test-level-finish-browser.py')))
    fixture['seed_cached_quest'](page, 'tall')
    audio['launch'](page, 'platformer', 'lava', gameId='placement-cached-quest',
                    questEncounters={'version': 1}, loot={'version': 1}, actionEnemyCount=2,
                    progression={'levels': 3}, actionJumpHeight=650, actionWalkSpeed=420, actionGravity=1500)
    wait(page, "playMintScene()?.loot && playMintScene()?.player?.texture.key === 'dyn_player'")
    audio['music'](page)
    collect(page, 'melee')
    assert page.evaluate('playMintScene().loot.has("melee")')
    print('PASS cached generated sprite replay retained the new rule and accepted a pickup', flush=True)


if __name__ == '__main__':
    with audio['sync_playwright']() as p:
        browser = p.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--disable-webgl', '--autoplay-policy=user-gesture-required'])
        for touch in (False, True):
            cases = [quest, arena, runner]
            cases.extend(lambda page, mobile, _files, name=name: quick_start(page, name, mobile)
                         for name in ('Runner', 'Action Quest', 'Shooter Arena'))
            if not touch:
                cases.append(lambda page, _mobile, _files: cached_quest(page))
            for case in cases:
                context, page, attempts, files, errors = audio['isolation'](browser, touch)
                try:
                    case(page, touch, files)
                    assert not attempts, attempts
                    assert not errors, errors
                except Exception:
                    print(f'Browser errors {errors}; blocked writes {attempts}', flush=True)
                    raise
                finally:
                    context.close()
