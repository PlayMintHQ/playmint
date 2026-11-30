"""Exercise Audio Lite in real Phaser and Web Audio using local gameplay."""

import base64
import json
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


ORIGIN = os.environ.get("PLAYMINT_AUDIO_TEST_URL", "http://127.0.0.1:4188").rstrip("/")
CLIPS = json.loads((Path(__file__).resolve().parents[1] / "src/game/audio/effectClips.json").read_text())
PROBE = """
window.audioProbe = { contexts: 0, sounds: [], gains: [] };
window.playMintScene = () => window.__PHASER_GAME?.scene.getScenes(true)[0];
window.AudioContext = class extends window.AudioContext {
  constructor(...args) {
    super(...args);
    audioProbe.contexts++;
    audioProbe.context = this;
  }
  createGain() {
    const node = super.createGain();
    audioProbe.gains.push(node);
    return node;
  }
  createBufferSource() {
    const node = super.createBufferSource();
    const start = node.start.bind(node);
    node.start = (...args) => {
      start(...args);
      const [, offset, duration] = args;
      const next = { loop: node.loop, offset, duration, active: true, length: node.buffer.length };
      audioProbe.sounds.push(next);
      node.addEventListener('ended', () => { next.active = false; });
      const stop = node.stop.bind(node);
      node.stop = (...args) => { next.active = false; return stop(...args); };
    };
    return node;
  }
};
"""


def isolation(browser, mobile=False):
    context = browser.new_context(
        viewport={"width": 393 if mobile else 1280, "height": 850},
        is_mobile=mobile, has_touch=mobile,
    )
    attempts, files, errors = [], [], []

    def route(request):
        req = request.request
        url = urlsplit(req.url)
        if req.method != "GET":
            attempts.append((req.method, url.path))
            request.abort()
        elif f"{url.scheme}://{url.netloc}" != ORIGIN:
            request.abort()
        elif url.path.startswith("/api/"):
            request.fulfill(status=404, json={})
        else:
            if req.resource_type == "fetch" and url.path.endswith((".mp3", ".wav")):
                files.append(url.path)
            request.continue_()

    context.route("**/*", route)
    context.add_init_script(PROBE)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    return context, page, attempts, files, errors


def wait(page, value):
    page.wait_for_function(value, timeout=12000)


def launch(page, game_type, theme, **settings):
    payload = {"gameType": game_type, "gameName": "Audio Lite test", "themeKey": theme, **settings}
    encoded = base64.b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode()
    assert page.goto(f"{ORIGIN}/?audioTest={game_type}#config={encoded}").ok
    wait(page, "() => playMintScene()?.gameModeManager?.activeMode && playMintScene()?.player?.body")


def count(page, cue):
    return page.evaluate("""([offset, duration]) => audioProbe.sounds.filter(
      (sound) => !sound.loop && sound.offset === offset && sound.duration === duration).length""", CLIPS[cue])


def hear(page, cue, calls=1):
    page.wait_for_function("""([offset, duration, calls]) => audioProbe.sounds.filter(
      (sound) => !sound.loop && sound.offset === offset && sound.duration === duration).length >= calls""",
                           arg=[*CLIPS[cue], calls], timeout=10000)


def loops(page):
    return page.evaluate("audioProbe.sounds.filter((sound) => sound.loop && sound.active).length")


def music(page):
    wait(page, "() => audioProbe.sounds.filter((sound) => sound.loop && sound.active).length === 1")


def grounded(page):
    wait(page, """() => {
      const body = playMintScene()?.player?.body;
      return body?.blocked.down || body?.touching.down;
    }""")


def runner(page, files):
    launch(page, "runner", "lava")
    page.evaluate("playMintScene().gameModeManager.activeMode.obstacleTimer.paused = true")
    grounded(page)
    assert page.evaluate("audioProbe.contexts") == 0 and not files, (page.evaluate("audioProbe.contexts"), files)
    page.keyboard.press("KeyA")
    music(page)
    assert len(files) == 2 and any("/volcanic" in item for item in files), files
    grounded(page)
    page.keyboard.press("Space")
    hear(page, "jump")
    hear(page, "landing")
    page.evaluate("""() => {
      const s = playMintScene();
      const { x, y } = s.player.body.center;
      s.gameModeManager.activeMode.coins.create(x, y, 'coin');
    }""")
    hear(page, "pickup")

    picker = page.get_by_role("button", name="Audio settings")
    picker.click()
    wait(page, "playMintScene().isGamePaused")
    assert loops(page) == 0
    music_range = page.get_by_role("slider", name="Music volume")
    effects_range = page.get_by_role("slider", name="Sound effects volume")
    music_range.fill("22")
    effects_range.fill("81")
    assert page.evaluate("audioProbe.gains.map((node) => node.gain.value).map(v => Math.round(v*100))") == [22, 81]
    mute = page.get_by_role("checkbox", name="Mute all audio")
    mute.check()
    picker.click()
    wait(page, "!playMintScene().isGamePaused")
    assert loops(page) == 0
    jumps = count(page, "jump")
    page.keyboard.press("Space")
    grounded(page)
    assert count(page, "jump") == jumps
    picker.click()
    mute.uncheck()
    picker.click()
    music(page)
    assert len(files) == 2
    grounded(page)

    page.evaluate("""() => {
      const s = playMintScene();
      const { x, y } = s.player.body.center;
      s.gameModeManager.activeMode.obstacles.create(x, y, 'crate');
    }""")
    hear(page, "collision")
    hear(page, "gameOver")
    assert loops(page) == 0 and count(page, "collision") == 1 and count(page, "gameOver") == 1
    page.get_by_role("button", name="Play Again").click()
    music(page)
    assert len(files) == 2
    page.get_by_role("button", name="PlayMint").click()
    wait(page, "!window.__PHASER_GAME")
    assert loops(page) == 0
    wait(page, "audioProbe.context.state === 'suspended'")
    launch(page, "platformer", "ice", actionEnemyCount=0, actionProjectileEnabled=True)
    assert loops(page) == 0
    page.keyboard.press("KeyA")
    music(page)
    assert any("/ice" in item for item in files)
    page.get_by_role("button", name="Audio settings").click()
    assert page.get_by_role("slider", name="Music volume").input_value() == "22"
    assert page.get_by_role("slider", name="Sound effects volume").input_value() == "81"
    print("PASS Runner music, jump, landing, pickup, collision, result, restart, settings, navigation and persistence")


def action_quest(page, files):
    launch(page, "platformer", "forest", actionEnemyCount=0, actionProjectileEnabled=True, worldWidth=4000)
    grounded(page)
    page.keyboard.press("KeyD")
    music(page)
    assert any("/forest" in item for item in files)
    grounded(page)
    page.keyboard.press("Space")
    hear(page, "jump")
    hear(page, "landing")
    grounded(page)
    page.evaluate("""() => {
      const s = playMintScene();
      const { x, y } = s.player.body.center;
      const e = s.gameModeManager.activeMode.enemies.create(x + 92, y, 'crate').setScale(0.65);
      e.body.setAllowGravity(false);
      e.health = 2;
    }""")
    page.keyboard.press("KeyF")
    hear(page, "questShot")
    hear(page, "projectileImpact")
    hear(page, "enemyDamage")
    page.keyboard.press("KeyE")
    hear(page, "melee")
    hear(page, "enemyDefeat")
    assert count(page, "punch") == 0
    page.evaluate("playMintScene().winGame()")
    hear(page, "victory")
    assert loops(page) == 0
    print("PASS Action Quest independent melee and projectile, enemy damage and defeat, and victory")


def mobile_shooter(page, files):
    launch(page, "shooter", "city", worldWidth=1100, worldHeight=850,
           shooterEnemiesPerWave=1, shooterWaveCount=2, shooterEnemySpeed=8,
           shooterEdge="wall", shooterHazardCount=0)
    audio = page.get_by_role("button", name="Audio settings")
    audio.tap()
    wait(page, "playMintScene().isGamePaused")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    audio.tap()
    music(page)
    assert any("/futuristic" in item for item in files)
    assert count(page, "arenaShot") == 0
    shoot = page.get_by_role("button", name="Fire")
    input_device = page.context.new_cdp_session(page)
    for shots in [1, 2, 3]:
        # Shooter's next wave adds another enemy to the base count.
        page.evaluate("""() => {
          const s = playMintScene();
          const m = s.gameModeManager.activeMode;
          const enemy = m.enemies.getChildren()[0];
          enemy.body.reset(s.player.x + 80, s.player.y);
          enemy.health = 1;
        }""")
        rect = shoot.bounding_box()
        center = {"x": rect["x"] + rect["width"] / 2, "y": rect["y"] + rect["height"] / 2}
        input_device.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [center]})
        hear(page, "arenaShot", shots)
        input_device.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        hear(page, "projectileImpact", shots)
        hear(page, "enemyDefeat", shots)
        if shots == 1:
            hear(page, "waveComplete")
        if shots < 3:
            wait(page, "playMintScene().gameModeManager.activeMode.fireCooldown <= 0")
    hear(page, "victory")
    assert loops(page) == 0 and count(page, "arenaShot") == 3
    print("PASS mobile Shooter Arena, native touch unlock, manual fire, impacts, wave and victory sounds")


def mobile_boxer(page, files):
    assert page.goto(ORIGIN + "/melee-preview").ok
    grounded(page)
    page.keyboard.press("KeyD")
    music(page)
    assert any("/forest" in item for item in files)
    page.get_by_role("button", name="Melee Attack").tap()
    hear(page, "punch")
    page.get_by_role("button", name="Shoot", exact=True).tap()
    hear(page, "questShot")
    assert count(page, "melee") == 0
    print("PASS verified Action Quest boxer emits punch and separate projectile cues on touch")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"),
        args=["--no-sandbox", "--autoplay-policy=user-gesture-required"],
    )
    for scenario, mobile in [(runner, False), (action_quest, False), (mobile_shooter, True), (mobile_boxer, True)]:
        context, page, attempts, files, errors = isolation(browser, mobile)
        try:
            scenario(page, files)
            assert not attempts, attempts
            assert not errors, errors
        finally:
            context.close()
    browser.close()
