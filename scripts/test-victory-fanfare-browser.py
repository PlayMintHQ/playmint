"""Verify the approved fanfare on real final-victory paths and touch input."""
import runpy
import shutil
from pathlib import Path

audio = runpy.run_path(str(Path(__file__).with_name('test-audio-lite-browser.py')))
sounds = 'audioProbe.sounds.filter(s => !s.loop && s.duration === undefined && s.bufferDuration >= 5 && s.bufferDuration <= 8)'


def victory(page, mode, touch):
    settings = {'progression': {'levels': 2 if mode == 'runner' else 1},
                'actionEnemyCount': 0, 'shooterWaveCount': 1, 'shooterEnemiesPerWave': 1,
                'shooterEdge': 'wall', 'shooterHazard': 'none', 'worldWidth': 1700}
    audio['launch'](page, mode, 'ice', **settings)
    audio_button = page.get_by_role('button', name='Audio settings')
    (audio_button.tap if touch else audio_button.click)()
    page.get_by_role('slider', name='Sound effects volume').fill('41')
    (audio_button.tap if touch else audio_button.click)()
    audio['music'](page)
    if mode == 'runner':
        finish = """() => {
          const mode = playMintScene().gameModeManager.activeMode;
          mode.obstacleTimer.paused = true;
          mode.distance = mode.finishDistance - 12;
        }"""
        page.evaluate(finish)
        audio['hear'](page, 'waveComplete')
        page.get_by_text('Level 2 / 2', exact=True).wait_for()
        assert not audio['count'](page, 'victory')
        page.evaluate(finish)
    else:
        page.evaluate("""() => {
          const s = playMintScene(), m = s.gameModeManager.activeMode;
          if (m.winZone) s.player.body.reset(m.winZone.x, m.winZone.y);
          else for (const enemy of m.enemies.getChildren().slice()) {
            enemy.health = 1;
            m.damageEnemy(enemy);
          }
        }""")
        audio['wait'](page, """() => {
          const mode = playMintScene().gameModeManager.activeMode;
          return mode.boss?.fighter?.active || mode.boss?.active;
        }""")
        page.evaluate("""() => {
          const m = playMintScene().gameModeManager.activeMode;
          const boss = m.boss.fighter || m.boss;
          while (boss.health > 0) m.damageEnemy(boss);
        }""")
    again = page.get_by_role('button', name='Play Again')
    again.wait_for()
    audio['hear'](page, 'victory')
    assert page.evaluate(f'{sounds}.length === 1 && {sounds}[0].active')
    assert page.evaluate('Math.round(audioProbe.gains[1].gain.value * 100)') == 41
    if touch:
        audio['wait'](page, f'!{sounds}[0].active')
        assert audio['count'](page, 'victory') == 1
    assert audio['loops'](page) == 0
    (again.tap if touch else again.click)()
    audio['music'](page)
    assert page.evaluate(f'{sounds}.every(s => !s.active)')
    assert audio['count'](page, 'victory') == 1
    print(f'PASS {mode} {"touch full fanfare" if touch else "desktop early retry"}, result UI and effects gain', flush=True)


if __name__ == '__main__':
    with audio['sync_playwright']() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'),
            args=['--no-sandbox', '--autoplay-policy=user-gesture-required'])
        for touch in (False, True):
            for mode in ('runner', 'platformer', 'shooter'):
                context, page, attempts, files, errors = audio['isolation'](browser, touch)
                try:
                    victory(page, mode, touch)
                    assert sum(Path(file).name.startswith('victory') for file in files) == 1, files
                    assert not attempts, attempts
                    assert not errors, errors
                finally:
                    context.close()
        browser.close()
