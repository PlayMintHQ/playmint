"""Verify progression placement, markers and result audio without provider traffic."""

import runpy
import shutil
from pathlib import Path


audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
launch = audio['launch']
wait = audio['wait']


def seed_cached_quest(page, aspect):
    page.add_init_script("localStorage.setItem('PM_FORCE_CACHE', '1')")
    assert page.goto(audio['ORIGIN'] + '/').ok
    page.evaluate("""async (aspect) => {
      const makeImage = async (w, h, left, top, width, height) => {
        const art = document.createElement('canvas');
        art.width = w; art.height = h;
        const ctx = art.getContext('2d');
        ctx.fillStyle = '#b747ba';
        ctx.fillRect(left, top, width, height);
        return new Promise(resolve => art.toBlob(resolve));
      };
      const read = (url) => fetch(url).then(res => res.blob());
      const background = await read('/assets/themes/forest/bg_far.png');
      const stone = await read('/assets/stone_tile.png');
      const enemy = aspect === 'tall' ? await makeImage(80, 152, 20, 10, 39, 109)
        : await makeImage(155, 81, 22, 8, 110, 48);
      const player = await makeImage(32, 48, 6, 1, 20, 47);
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('playmint-cache', 1);
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore('games', { keyPath: 'id' });
          store.createIndex('promptKey', 'promptKey'); store.createIndex('lastAccess', 'lastAccess');
        };
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      });
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put({
        id: 'placement-cached-quest', schemaVersion: 2, lastAccess: Date.now(),
        config: { gameType: 'platformer', themeKey: 'lava' },
        images: { player, enemy, floor: stone, platform: stone, background_far: background, obstacle: stone },
        assetMeta: { view: 'side', artRev: 20261105, tags: [aspect === 'tall' ? 'forest' : 'desert'], slots: {} },
      });
      await new Promise((resolve, reject) => {tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);});
      db.close();
    }""", aspect)


def placement(page, art, theme):
    settings = dict(progression={'levels': 3}, worldWidth=4000, actionEnemyCount=4)
    if art != 'built-in':
        seed_cached_quest(page, art)
        settings['gameId'] = 'placement-cached-quest'
    launch(page, 'platformer', 'lava', **settings)
    if art != 'built-in':
        wait(page, "playMintScene()?.gameModeManager.activeMode.enemies.getChildren()[0]?.texture.key === 'dyn_enemy'")
    page.keyboard.press('KeyG')
    audio['music'](page)
    all_heights = set()
    for level in range(1, 4):
        page.get_by_text(f'Level {level} / 3', exact=True).wait_for()
        snapshot = page.evaluate("""(expectedFoot) => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          const enemies = m.enemies.getChildren().filter(e => e.active);
          const fits = enemies.every(({body, patrolLane}) => patrolLane &&
            Math.abs(body.bottom - patrolLane.y) < 0.75 && m.solidBodies.every(solid =>
              Math.min(body.right, solid.right) - Math.max(body.left, solid.left) < 0.75 ||
              Math.min(body.bottom, solid.bottom) - Math.max(body.top, solid.top) < 0.75));
          const feetFit = expectedFoot === null || enemies.every(e =>
            Math.abs(e.y + (expectedFoot - e.displayOriginY) * e.scaleY - e.patrolLane.y) < 0.75);
          return { fits, feetFit, count: enemies.length, heights: enemies.map(e => e.patrolLane.y),
            marker: m.exitMarker.name, markerHasPhysics: !!m.exitMarker.body };
        }""", {'tall': 119, 'wide': 56}.get(art))
        assert snapshot['count'] == 4 and snapshot['fits'] and snapshot['feetFit'], snapshot
        kind = 'boss' if level == 3 else 'exit'
        assert snapshot['marker'] == f'{kind}-{theme}-marker' and not snapshot['markerHasPhysics'], snapshot
        all_heights.update(snapshot['heights'])
        if level == 1:
            x = page.evaluate('playMintScene().gameModeManager.activeMode.enemies.getChildren()[0].x')
            page.wait_for_function('x => Math.abs(playMintScene().gameModeManager.activeMode.enemies.getChildren()[0].x - x) > 2', arg=x)
        assert audio['count'](page, 'victory') == 0
        page.evaluate("""() => {
          const s = playMintScene(), mode = s.gameModeManager.activeMode;
          s.player.body.reset(mode.winZone.x, mode.winZone.y);
        }""")
    page.get_by_role('progressbar', name='Guardian').wait_for()
    assert len(all_heights) >= 4, all_heights
    assert page.evaluate("""() => {
      const s = playMintScene(), m = s.gameModeManager.activeMode;
      return m.exitMarker.scene === undefined && Math.abs(m.boss.body.bottom - s.floor.body.top) < 0.75 &&
        m.boss.body.x > m.winZone.x && m.boss.x >= m.bossLane.left && m.boss.x <= m.bossLane.right;
    }""")
    x = page.evaluate('playMintScene().gameModeManager.activeMode.boss.x')
    page.wait_for_function('x => Math.abs(playMintScene().gameModeManager.activeMode.boss.x - x) > 10', arg=x)
    print(f'PASS {art} Quest sprite on {len(all_heights)} surface heights across 3 levels, patrol, gates and Guardian')


def runner_gate(page, _files):
    launch(page, 'runner', 'ice', progression={'levels': 2})
    page.keyboard.press('KeyG')
    audio['music'](page)
    page.evaluate("""() => {
      const mode = playMintScene().gameModeManager.activeMode;
      mode.distance = mode.finishDistance - 180;
    }""")
    wait(page, 'playMintScene().gameModeManager.activeMode.finishMarker')
    assert page.evaluate("""() => {
      const s = playMintScene(), gate = s.gameModeManager.activeMode.finishMarker;
      return gate.name === 'finish-ice-marker' && gate.y === s.floor.body.top && !gate.body;
    }""")
    page.get_by_text('Level 1 complete', exact=True).wait_for()
    audio['hear'](page, 'waveComplete')
    assert audio['count'](page, 'victory') == 0
    page.get_by_text('Level 2 / 2', exact=True).wait_for()
    print('PASS mobile Runner scrolls through a themed finish and plays only the intermediate cue')


def outcomes(page, mode):
    launch(page, mode, 'ice', actionEnemyCount=0, shooterEnemySpeed=40)
    page.keyboard.press('KeyG')
    audio['music'](page)
    page.evaluate('playMintScene().hitObstacle(playMintScene().player, null)')
    audio['hear'](page, 'gameOver')
    cue = 'collision' if mode == 'runner' else 'playerDamage'
    assert page.evaluate("""([impact, result]) => {
      const cue = ([offset, duration]) => audioProbe.sounds.find(s => !s.loop && s.offset === offset && s.duration === duration);
      return cue(result).startAt + 0.005 >= cue(impact).startAt + cue(impact).duration;
    }""", [audio['CLIPS'][cue], audio['CLIPS']['gameOver']])
    assert audio['count'](page, 'gameOver') == 1 and audio['count'](page, 'victory') == 0
    page.get_by_role('button', name='Play Again').click()
    audio['music'](page)
    page.evaluate('playMintScene().winGame()')
    audio['hear'](page, 'victory')
    assert audio['count'](page, 'victory') == 1 and audio['count'](page, 'gameOver') == 1
    print(f'PASS {mode}: different single result cues and defeat audio starts after the impact')


if __name__ == '__main__':
    with audio['sync_playwright']() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--autoplay-policy=user-gesture-required'])
        scenarios = [
            (lambda page, _: placement(page, 'built-in', 'lava'), True),
            (lambda page, _: placement(page, 'tall', 'forest'), True),
            (lambda page, _: placement(page, 'wide', 'desert'), False),
            (runner_gate, True),
        ]
        for mode in ['runner', 'platformer', 'shooter']:
            scenarios.append((lambda page, _, kind=mode: outcomes(page, kind), False))
        for scenario, mobile in scenarios:
            context, page, attempts, files, errors = audio['isolation'](browser, mobile)
            try:
                scenario(page, files)
                assert not attempts, attempts
                assert not errors, errors
            finally:
                context.close()
        browser.close()
