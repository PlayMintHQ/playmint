"""Regression checks against a local Vite dev server. Requires Python Playwright and Chromium."""
import argparse
import base64
import json
import shutil
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


SCENE = "window.__PHASER_GAME?.scene.scenes[0]"
MODE = SCENE + "?.gameModeManager?.activeMode"
LAYOUT = [
    dict(x=x, y=y, scaleX=2, hasEnemy=enemy)
    for x, y, enemy in [(310, 925, True), (540, 893, False), (760, 870, True), (1030, 865, False)]
]


def share_url(origin, config):
    payload = base64.b64encode(json.dumps(config, separators=(",", ":")).encode())
    return f"{origin}/#config={payload.decode()}"


def observe_requests(context, origin):
    paid, errors = [], []

    def guard(route):
        url = urlparse(route.request.url)
        if url.path in ("/api/generate", "/api/animate") or "googleapis.com" in url.netloc and "generative" in url.netloc:
            paid.append(url.path)
            route.abort()
        elif url.netloc == urlparse(origin).netloc or url.scheme in ("blob", "data"):
            route.continue_()
        else:
            route.abort()

    context.route("**/*", guard)
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if "Phaser Preloader Error" in msg.text or "not found in texture" in msg.text else None)
    return page, paid, errors


def capture(browser, origin, folder, baseline):
    folder.mkdir(parents=True, exist_ok=True)
    for scene, mode, theme in [("winter", "runner", "ice"), ("forest", "platformer", "forest")]:
        context = browser.new_context(viewport={"width": 1024, "height": 640}, device_scale_factor=1, service_workers="block")
        page, paid, errors = observe_requests(context, origin)
        page.add_init_script("let seed=2411; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)")
        cfg = dict(gameName="Winter Run" if scene == "winter" else "Forest Quest", gameType=mode,
                   themeKey=theme, secondaryThemeKey=theme, runSpeed=300, obstacleScaleMin=1,
                   obstacleScaleMax=1, worldWidth=2600, actionEnemyCount=2, layoutArray=LAYOUT)
        page.goto(share_url(origin, cfg))
        page.wait_for_function(f"{MODE}?.scene.player?.body")
        page.evaluate("""name => new Promise(resolve => {
          const s = window.__PHASER_GAME.scene.scenes[0], mode = s.gameModeManager.activeMode;
          let steps = 0;
          function freeze() {
            steps++;
            const obstacle = mode.obstacles?.getChildren()[0];
            const ready = name === 'winter' ? obstacle && obstacle.x < s.cameras.main.worldView.centerX + 70 : steps >= 40;
            if (ready) { s.events.off('postupdate', freeze); s.scene.pause(); resolve(); }
          }
          s.events.on('postupdate', freeze);
        })""", scene)
        page.locator("canvas").first.screenshot(path=str(folder / f"{scene}.png"))
        metrics = page.evaluate("""() => {
          const s = window.__PHASER_GAME.scene.scenes[0], m = s.gameModeManager.activeMode;
          const prop = m.obstacles?.getChildren()[0] || m.enemies.getChildren()[0];
          const assets = performance.getEntriesByType('resource').filter(r => r.name.includes('/assets/') && !r.name.includes('/src/'));
          return {width: prop.displayWidth, height: prop.displayHeight, texture: prop.texture.key,
                  bottom: prop.body.bottom, requests: assets.length, bytes: assets.reduce((n,r)=>n+r.encodedBodySize,0)};
        }""")
        print(scene, metrics, flush=True)
        if not baseline:
            assert not errors, errors
            if scene == "winter":
                assert abs(metrics["width"] / metrics["height"] - 47 / 99) < 0.001
                assert metrics["bottom"] == 1000
            else:
                assert metrics["texture"] == "slug" and metrics["bottom"] == 909
        assert not paid, paid
        context.close()


def play_modes(browser, origin):
    for label, game_type, prompt in [
        ("Action Quest", "platformer", "forest runner"),
        ("Runner", "runner", "ice shooter arena"),
        ("Shooter Arena", "shooter", "city action quest"),
    ]:
        mobile = game_type == "shooter"
        context = browser.new_context(viewport={"width": 390 if mobile else 1280, "height": 844 if mobile else 720},
                                      is_mobile=mobile, has_touch=mobile, service_workers="block")
        page, paid, errors = observe_requests(context, origin)
        page.goto(origin)
        button = page.get_by_role("button", name=label, exact=True)
        if "active" not in button.get_attribute("class").split():
            button.click()
        page.get_by_placeholder("e.g.", exact=False).fill(prompt)
        page.get_by_role("button", name="Generate", exact=True).click()
        page.wait_for_function(f"location.hash.startsWith('#config=') && {MODE}?.scene.gameConfig.gameType === '{game_type}' && !window.__GAME_IS_TRANSITIONING", timeout=35000)
        if mobile:
            fire = page.get_by_role("button", name="Fire", exact=True)
            assert fire.is_visible()
            # Give an enemy time in range with no input. The pool stays empty.
            page.wait_for_function(f"{MODE}.findTargetInRange()")
            page.wait_for_timeout(350)
            assert page.evaluate(f"{MODE}.projectiles.getLength()") == 0
            page.evaluate(f"""() => {{
              const m={MODE}, original=m.fireAt.bind(m);
              m.fireAt = target => {{ window.observedAssistedShot = true; return original(target); }};
            }}""")
            # A tap may start and finish between two Phaser updates.
            fire.tap()
            page.wait_for_function(f"window.observedAssistedShot && {MODE}.projectiles.getLength() > 0")
        else:
            page.wait_for_function(f"{SCENE}.player.body.blocked.down || {SCENE}.player.body.touching.down")
            if game_type == "platformer":
                start = page.evaluate(f"{SCENE}.player.x")
                page.keyboard.down("ArrowRight")
                page.wait_for_function(f"{SCENE}.player.x > {start+8}")
                page.keyboard.up("ArrowRight")
                frames = page.evaluate(f"""() => new Promise(resolve => {{
                  const enemy={MODE}.enemies.getChildren()[0], seen=new Set();
                  function changed(anim, frame) {{
                    seen.add(frame.textureFrame);
                    if (seen.size === 4) {{enemy.off('animationupdate', changed); resolve([...seen]);}}
                  }}
                  enemy.on('animationupdate', changed);
                }})""")
                assert len(frames) == 4
                page.keyboard.press("e")
                page.wait_for_function(f"{MODE}.meleeCooldown > 0")
            page.keyboard.press("Space")
            page.wait_for_function(f"{SCENE}.player.body.velocity.y < 0")
            page.get_by_title("Fullscreen", exact=True).first.click()
            page.wait_for_function("document.fullscreenElement")
            page.evaluate("document.exitFullscreen()")
            if page.get_by_role("button", name="Save to My Games", exact=True).count():
                page.get_by_role("button", name="Save to My Games", exact=True).first.click()
                page.get_by_role("dialog").first.wait_for()
                print(label, "guest Save opens auth dialog", flush=True)
        if game_type == "platformer":
            page.goto(origin + "/my-games")
            page.get_by_text("Sign in to see the games you have saved.", exact=False).wait_for()
        assert not paid and not errors, (paid, errors)
        print(label, "guest input and selected mode OK", flush=True)
        context.close()


def check_other_controls(browser, origin):
    for mode, theme in [("runner", "ice"), ("platformer", "forest"), ("shooter", "city")]:
        mobile = mode != "shooter"
        context = browser.new_context(viewport={"width": 390 if mobile else 1280, "height": 844 if mobile else 720},
                                      is_mobile=mobile, has_touch=mobile, service_workers="block")
        page, paid, errors = observe_requests(context, origin)
        cfg = dict(gameName="Control check", gameType=mode, themeKey=theme)
        page.goto(share_url(origin, cfg))
        page.wait_for_function(f"{MODE}?.scene.player?.body")
        if mobile:
            page.wait_for_function(f"{SCENE}.player.body.blocked.down || {SCENE}.player.body.touching.down")
            page.get_by_role("button", name="Jump", exact=True).tap()
            page.wait_for_function(f"{SCENE}.player.body.velocity.y < 0")
        else:
            page.keyboard.press("f")
            page.wait_for_function(f"{MODE}.projectiles.getLength() > 0")
        assert not paid and not errors, (paid, errors)
        print(mode, "touch jump" if mobile else "keyboard fire", "OK", flush=True)
        context.close()


def check_cache(browser, origin):
    context = browser.new_context(service_workers="block")
    page, paid, errors = observe_requests(context, origin)
    page.goto(origin)
    actual = page.evaluate("""async () => {
      const cache = await import('/src/game/assetCache/index.js');
      const db = await import('/src/game/assetCache/idbBackend.js');
      localStorage.setItem('PM_FORCE_CACHE','1');
      const prompt = 'forest quest with amber rocks';
      const key = cache.makePromptKey(prompt, 'platformer');
      const blob = await (await fetch('/assets/themes/forest/forest-surface.png')).blob();
      const entry = {id:'qa-local-art', schemaVersion:2, sourcePrompt:prompt, promptKey:key,
        createdAt:1, lastAccess:1, config:{gameType:'platformer',themeKey:'forest',actionWalkSpeed:111,gameName:'Old'},
        images:{floor:blob}, assetMeta:{view:'side',slots:{}}};
      await db.putGame(entry);
      const config = {gameType:'platformer',themeKey:'forest',actionWalkSpeed:321,gameName:'New'};
      const hit = await cache.generateOrRestoreAssets({config,userPrompt:prompt,promptKey:key});
      await db.putGame({...entry,schemaVersion:1});
      await cache.generateOrRestoreAssets({config,userPrompt:prompt,promptKey:key});
      const saved = await cache.getGameById(entry.id);
      return [hit.assetMeta.run.tier,hit.config.actionWalkSpeed,hit.config.gameName,hit.preloadedImages.floor.width,
              saved.config.actionWalkSpeed,saved.preloadedImages.floor.width];
    }""")
    assert actual == ["exact", 321, "New", 96, 111, 96], actual
    assert not paid and not errors, (paid, errors)
    print("IndexedDB exact reuse and legacy saved art OK", flush=True)
    context.close()


def check_refusal(browser, origin):
    # Synthetic HTTP refusals exercise both provider clients without contacting either service.
    context = browser.new_context(service_workers="block")
    page, paid, errors = observe_requests(context, origin)
    page.goto(origin)
    for endpoint, status in [("generate", 429), ("animate", 402)]:
        calls = []
        def refuse(route):
            calls.append(urlparse(route.request.url).path)
            route.fulfill(status=status, json={"kind": "quota", "error": "quota exhausted"})
        context.route("**/api/generate", refuse)
        context.route("**/api/animate", refuse)
        page.reload()
        kinds = page.evaluate("""async first => {
          const gemini = await import('/src/game/assetPipeline/providers/geminiImage.js');
          const pix = await import('/src/game/assetPipeline/providers/pixellabAnimation.js');
          const art = new Image();
          art.src = '/assets/dude.png';
          await art.decode();
          const canvas = document.createElement('canvas');
          canvas.width = 32; canvas.height = 48;
          canvas.getContext('2d').drawImage(art, 0, 0, 32, 48, 0, 0, 32, 48);
          const text = () => gemini.generateJson({prompt:'test'});
          const image = () => gemini.generateImage({prompt:'test'});
          const anim = () => pix.animateHeroRun(canvas);
          const errors = [];
          for (const call of [first === 'generate' ? text : anim, image, anim]) {
            try { await call(); } catch (error) { errors.push(error.kind); }
          }
          return errors;
        }""", endpoint)
        assert calls == ["/api/" + endpoint] and kinds == ["quota"] * 3, (calls, kinds)
        context.unroute("**/api/generate", refuse)
        context.unroute("**/api/animate", refuse)
    assert not paid and not errors, (paid, errors)
    print("Gemini 429 and PixelLab 402: one simulated request each, no fallback", flush=True)
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="http://127.0.0.1:4173")
    parser.add_argument("--captures", type=Path)
    parser.add_argument("--baseline", action="store_true", help="Capture the reference commit without new assertions")
    args = parser.parse_args()
    if urlparse(args.origin).hostname not in ("localhost", "127.0.0.1"):
        parser.error("Use a local Vite server and a disposable browser context.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
        if args.captures:
            capture(browser, args.origin, args.captures, args.baseline)
        if not args.baseline:
            check_refusal(browser, args.origin)
            check_cache(browser, args.origin)
            play_modes(browser, args.origin)
            check_other_controls(browser, args.origin)
        browser.close()
