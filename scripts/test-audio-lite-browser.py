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
      const [when, offset, duration] = args;
      const startAt = Math.max(when, this.currentTime);
      const next = { loop: node.loop, offset, duration, startAt, active: true, bufferDuration: node.buffer.duration };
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


def enter(page):
    start = page.get_by_role('button', name='Tap to Play', exact=True)
    # A previous Play gesture or a muted browser can already have a canvas.
    # Wait for either path so asynchronous cached preview routes still work.
    start.or_(page.locator('canvas')).first.wait_for()
    if start.is_visible():
        if page.evaluate('navigator.maxTouchPoints > 0'):
            start.tap()
        else:
            start.click()


def launch(page, game_type, theme, **settings):
    payload = {"gameType": game_type, "gameName": "Audio Lite test", "themeKey": theme, **settings}
    encoded = base64.b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode()
    assert page.goto(f"{ORIGIN}/?audioTest={game_type}#config={encoded}").ok
    enter(page)
    wait(page, "() => playMintScene()?.gameModeManager?.activeMode && playMintScene()?.player?.body")


def count(page, cue):
    if cue == "victory":
        return page.evaluate("audioProbe.sounds.filter(s => !s.loop && s.duration === undefined && s.bufferDuration >= 5 && s.bufferDuration <= 8).length")
    return page.evaluate("""([offset, duration]) => audioProbe.sounds.filter(
      (sound) => !sound.loop && sound.offset === offset && sound.duration === duration).length""", CLIPS[cue])


def hear(page, cue, calls=1):
    if cue == "victory":
        page.wait_for_function("n => audioProbe.sounds.filter(s => !s.loop && s.duration === undefined && s.bufferDuration >= 5 && s.bufferDuration <= 8).length >= n",
                               arg=calls, timeout=10000)
        return
    page.wait_for_function("""([offset, duration, calls]) => audioProbe.sounds.filter(
      (sound) => !sound.loop && sound.offset === offset && sound.duration === duration).length >= calls""",
                           arg=[*CLIPS[cue], calls], timeout=10000)


def loops(page):
    return page.evaluate("audioProbe.sounds.filter((sound) => sound.loop && sound.active).length")


def toggle_audio(page, touch=False):
    menu = page.get_by_role('button', name='Game menu', exact=True)
    audio = page.get_by_role('button', name='Audio settings', exact=True)
    activate = lambda button: button.tap() if touch else button.click()
    if menu.get_attribute('aria-expanded') == 'true':
        activate(menu)
    else:
        activate(menu)
        activate(audio)


def music(page):
    wait(page, "() => audioProbe.sounds.filter((sound) => sound.loop && sound.active).length === 1")


def combat_music(page, files):
    music(page)
    tracks = [Path(item).name for item in files if item.endswith(".mp3")]
    assert len(tracks) == 1 and tracks[0].startswith(("combat.", "combat-")), tracks


def grounded(page):
    wait(page, """() => {
      const body = playMintScene()?.player?.body;
      return body?.blocked.down || body?.touching.down;
    }""")


def runner(page, files):
    launch(page, "runner", "lava")
    page.evaluate("playMintScene().gameModeManager.activeMode.obstacleTimer.paused = true")
    grounded(page)
    music(page)
    assert page.evaluate("audioProbe.contexts") == 1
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

    toggle_audio(page)
    wait(page, "playMintScene().isGamePaused")
    assert loops(page) == 0
    music_range = page.get_by_role("slider", name="Music volume")
    effects_range = page.get_by_role("slider", name="Sound effects volume")
    music_range.fill("22")
    effects_range.fill("81")
    assert page.evaluate("audioProbe.gains.map((node) => node.gain.value).map(v => Math.round(v*100))") == [22, 81]
    mute = page.get_by_role("checkbox", name="Mute all audio")
    mute.check()
    toggle_audio(page)
    wait(page, "!playMintScene().isGamePaused")
    assert loops(page) == 0
    jumps = count(page, "jump")
    page.keyboard.press("Space")
    grounded(page)
    assert count(page, "jump") == jumps
    toggle_audio(page)
    mute.uncheck()
    toggle_audio(page)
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
    music(page)
    assert any("/ice" in item for item in files)
    toggle_audio(page)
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
    toggle_audio(page, touch=True)
    wait(page, "playMintScene().isGamePaused")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.get_by_role("slider", name="Music volume").fill("24")
    page.get_by_role("slider", name="Sound effects volume").fill("73")
    mute = page.get_by_role("checkbox", name="Mute all audio")
    mute.check()
    toggle_audio(page, touch=True)
    wait(page, "!playMintScene().isGamePaused")
    assert loops(page) == 0
    toggle_audio(page, touch=True)
    mute.uncheck()
    toggle_audio(page, touch=True)
    combat_music(page, files)
    assert page.evaluate("audioProbe.gains.map(({ gain }) => Math.round(gain.value * 100))") == [24, 73]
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
    print("PASS mobile Shooter Arena combat loop, volume, mute, manual fire, impacts, waves and victory")


def mobile_boxer(page, files):
    assert page.goto(ORIGIN + "/melee-preview").ok
    enter(page)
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


def seed_runner_art(page):
    assert page.goto(ORIGIN + "/").ok
    page.evaluate("""async () => {
      const fixtures = {
        background_far: '/assets/themes/forest/bg_far.png',
        floor: '/assets/themes/forest/ground_tile.png',
        obstacle: '/assets/crate.png',
        player: '/assets/dude.png',
      };
      const images = Object.fromEntries(await Promise.all(Object.entries(fixtures).map(async ([slot, url]) =>
        [slot, await (await fetch(url)).blob()])));
      const request = indexedDB.open('playmint-cache', 1);
      const db = await new Promise((resolve, reject) => {
        request.onerror = () => reject(request.error);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore('games', { keyPath: 'id' });
          store.createIndex('promptKey', 'promptKey');
          store.createIndex('lastAccess', 'lastAccess');
        };
        request.onsuccess = () => resolve(request.result);
      });
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put({
        id: 'runner-audio-regression', schemaVersion: 2, lastAccess: Date.now(), images,
        config: { gameType: 'runner', themeKey: 'forest' },
        assetMeta: { view: 'side', artRev: 20261105, slots: { player: { frames: {
          cols: 9, rows: 1, frameWidth: 32, frameHeight: 48,
          runFrameCount: 4, idleFrameIndex: 4, jumpFrameIndex: 6,
        } } } },
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }""")


def runner_resume(page, cached, mobile):
    if cached:
        seed_runner_art(page)
    options = {"gameId": "runner-audio-regression"} if cached else {}
    launch(page, "runner", "forest" if cached else "lava", **options)
    texture = "dyn_player" if cached else "fox"
    wait(page, f"playMintScene()?.player?.texture.key === '{texture}'")
    counts = """() => {
      const s = playMintScene();
      return {
        resize: s.scale.listenerCount('resize'),
        shutdown: s.events.listenerCount('shutdown'),
        destroy: s.events.listenerCount('destroy'),
        pointers: s.game.input.pointers.length,
      };
    }"""
    baseline = page.evaluate(counts)
    page.keyboard.press("KeyG")
    music(page)
    for run in range(4):
        grounded(page)
        current = page.evaluate(counts)
        assert current == baseline, (run, baseline, current)
        if mobile:
            page.get_by_role("button", name="Jump").tap()
        else:
            page.keyboard.press("Space")
        wait(page, "playMintScene().player.body.velocity.y < -50")
        toggle_audio(page)
        wait(page, "playMintScene().isGamePaused")
        assert loops(page) == 0
        if run:
            assert page.get_by_role("slider", name="Music volume").input_value() == str(26 + run)
        page.get_by_role("slider", name="Music volume").fill(str(27 + run))
        if mobile and run == 2:
            page.set_viewport_size({"width": 780, "height": 393})
            wait(page, "playMintScene().cameras.main.width > 700")
        toggle_audio(page)
        wait(page, "!playMintScene().isGamePaused")
        if mobile and run == 2:
            page.set_viewport_size({"width": 393, "height": 850})
            wait(page, "playMintScene().cameras.main.width < 400")
        music(page)
        grounded(page)
        wait(page, """() => {
          const { player, textures, cameras, tweens, time, anims } = playMintScene();
          const camera = cameras.main;
          const box = player.getBounds(), view = camera.worldView;
          return !tweens.paused && !time.paused && !anims.paused && player.alpha === 1 &&
            player.depth === 0 && player.anims.isPlaying && textures.get(player.texture.key) === player.texture &&
            player.willRender(camera) && camera.renderList.includes(player) &&
            box.right > view.left && box.left < view.right && box.bottom > view.top && box.top < view.bottom;
        }""")
        frame = page.evaluate("playMintScene().player.frame.name")
        page.wait_for_function("old => playMintScene().player.frame.name !== old", arg=frame, timeout=5000)
        if run < 3:
            old = page.evaluate("""() => {
              const s = playMintScene();
              s.hitObstacle(s.player, null);
              return s._bootId;
            }""")
            retry = page.get_by_role("button", name="Play Again")
            retry.wait_for()
            # A rotation callback queued on a dying run must be disposed before the next boot.
            page.evaluate("""() => {
              const s = playMintScene();
              const dyingRun = s._bootId;
              window.crossBootRefresh = false;
              window.orientationDeadline = performance.now() + 450;
              const schedule = window.setTimeout;
              window.setTimeout = (run, delay) => schedule(() => {
                if (s._bootId !== dyingRun) crossBootRefresh = true;
                run();
              }, delay);
              try { s.orientationHandler(); } finally { window.setTimeout = schedule; }
            }""")
            retry.click()
            page.wait_for_function("old => playMintScene()?._bootId > old && playMintScene().player?.body",
                                   arg=old, timeout=15000)
            wait(page, "() => performance.now() > orientationDeadline")
            assert page.evaluate("!crossBootRefresh")
    assert page.evaluate("audioProbe.contexts") == 1 and loops(page) == 1
    print(f"PASS Runner {'cached' if cached else 'built-in'} art after three restarts and repeated audio settings")


def archived_arena(page, files):
    cache_id = "943fcc96-6478-4941-b417-793551910dff"
    slots = ["background_far", "player", "enemy", "projectile"]
    meta = {
        "schemaVersion": 2, "slots": slots,
        "assetMeta": {"view": "topdown", "artRev": 0, "tags": ["desert"], "slots": {"player": {"artRev": 0}}},
        "config": {"gameType": "shooter", "themeKey": "space", "gameName": "Ancient Ruins Assault",
                   "shooterWaveCount": 3, "shooterEdge": "wall", "shooterHazardCount": 0},
    }
    fixture = Path(__file__).resolve().parents[1] / "public/assets"
    page.route("**/api/games/upload", lambda route: route.fulfill(json={"baseUrl": ORIGIN + "/mock-blob"}))
    page.route(f"**/mock-blob/games/{cache_id}/meta.json", lambda route: route.fulfill(json=meta))
    images = dict(zip(slots, ["themes/forest/bg_far.png", "dude.png", "crate.png", "crate.png"]))

    def serve_art(route):
        slot = Path(route.request.url).stem
        route.fulfill(path=fixture / images[slot], content_type="image/png")

    page.route(f"**/mock-blob/games/{cache_id}/*.png", serve_art)
    assert page.goto(ORIGIN + "/audio-arena-review").ok
    enter(page)
    wait(page, """() => {
      const s = playMintScene();
      return s?.useDynPlayer && s.player.texture.key === 'dyn_player' && s.textures.exists('dyn_enemy') &&
        s.gameConfig.gameName === 'Ancient Ruins Assault' && s.gameModeManager.activeMode.waveCount === 3;
    }""")
    page.keyboard.press("KeyG")
    combat_music(page, files)
    page.keyboard.press("KeyF")
    hear(page, "arenaShot")
    assert not page.get_by_text("Animating your character…").is_visible()
    print("PASS Ancient Ruins Assault cache replay used the combat loop and stored arena art")


def unavailable_arena(page, _files):
    assert page.goto(ORIGIN + "/audio-arena-review").ok
    assert "Ancient Ruins Assault artwork is unavailable" in page.get_by_role("alert").inner_text()
    assert not page.locator("canvas").count()
    print("PASS preview replay declines to start with missing stored artwork")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium"),
            args=["--no-sandbox", "--autoplay-policy=user-gesture-required"],
        )
        scenarios = [
            (runner, False), (action_quest, False), (mobile_shooter, True), (mobile_boxer, True),
            (lambda page, _files: runner_resume(page, False, True), True),
            (lambda page, _files: runner_resume(page, True, True), True),
            (lambda page, _files: runner_resume(page, True, False), False),
            (archived_arena, False), (unavailable_arena, False),
        ]
        for scenario, mobile in scenarios:
            context, page, attempts, files, errors = isolation(browser, mobile)
            try:
                scenario(page, files)
                assert not attempts, attempts
                assert not errors, errors
            finally:
                context.close()
        browser.close()
