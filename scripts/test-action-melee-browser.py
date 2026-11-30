"""Run against npm run dev. Requires Python Playwright and Chromium."""

import os
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


ORIGIN = os.environ.get("PLAYMINT_MELEE_TEST_URL", "http://127.0.0.1:4184").rstrip("/")
SCENE = "() => window.__PHASER_GAME?.scene.getScenes(true)[0]"
VISIBLE_SLASH = """!mode.meleePlayback && s.player.visible
  && mode.meleeAttacks.getChildren().some((a) => a.active && a.visible && a.body.enable
    && a.anims.currentAnim?.key === 'slash_anim')"""


def new_page(browser, *, mobile=False):
    context = browser.new_context(
        viewport={"width": 393 if mobile else 1280, "height": 850},
        has_touch=mobile,
        is_mobile=mobile,
    )
    post_requests = []
    page_errors = []

    def isolate(route):
        url = urlsplit(route.request.url)
        if route.request.method != "GET":
            post_requests.append((route.request.method, url.path))
            route.abort()
        elif f"{url.scheme}://{url.netloc}" != ORIGIN:
            route.abort()
        elif url.path.startswith("/api/"):
            route.fulfill(status=404, json={})
        else:
            route.continue_()

    context.route("**/*", isolate)
    page = context.new_page()
    page.add_init_script(f"window.meleeTestScene = {SCENE}")
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    return context, page, post_requests, page_errors


def wait(page, condition):
    page.wait_for_function(
        f"""() => {{
          const s = meleeTestScene();
          const mode = s?.gameModeManager?.activeMode;
          if (!s?.player?.body || !mode) return false;
          return {condition};
        }}""",
        timeout=10000,
    )


def enter(page):
    start = page.get_by_role('button', name='Tap to Play', exact=True)
    start.or_(page.locator('canvas')).first.wait_for()
    if start.is_visible():
        if page.evaluate('navigator.maxTouchPoints > 0'):
            start.tap()
        else:
            start.click()


def fixture(page):
    assert page.goto(ORIGIN + "/melee-preview").ok
    enter(page)
    wait(page, "s.gameConfig.name === 'Verified unarmed boxer' && mode.meleePlayback && s.player.body.blocked.down")


def exercise_desktop(page):
    fixture(page)
    page.evaluate("""() => {
      const s = meleeTestScene();
      const m = s.gameModeManager.activeMode;
      // Two stationary targets inside the current, forward-only melee box.
      window.targets = [72, 95].map((offset) => {
        const enemy = m.enemies.create(s.player.x + offset, s.player.body.center.y, 'crate');
        enemy.setScale(0.5);
        enemy.body.setAllowGravity(false);
        enemy.health = 3;
        return enemy;
      });
      const melee = m.melee.bind(m);
      m.melee = () => {
        window.swingOrigin = { x: s.player.x, y: s.player.body.center.y };
        melee();
      };
    }""")
    page.keyboard.press("KeyE")
    wait(page, "mode.meleePlayback.sprite.visible && !s.player.visible")
    wait(page, "window.targets.reduce((sum, enemy) => sum + enemy.health, 0) === 5")
    accepted = page.evaluate("""() => {
      const scene = meleeTestScene();
      const mode = scene.gameModeManager.activeMode;
      const atk = mode.meleeAttacks.getChildren().find((atk) => atk.active);
      return { visible: atk.visible, enabled: atk.body.enable, facing: atk.flipX,
        offset: atk.x - window.swingOrigin.x, center: atk.y - window.swingOrigin.y,
        length: mode.meleeAttacks.getLength() };
    }""")
    assert accepted == dict(visible=False, enabled=True, facing=False, offset=72, center=0, length=1), accepted
    page.keyboard.press("KeyE")
    wait(page, "mode.meleePlayback.sprite.visible && mode.meleePlayback.sprite.frame.name >= mode.meleePlayback.clip.contactFrame")
    wait(page, "!mode.meleePlayback.sprite.visible && s.player.visible")
    wait(page, "mode.meleeCooldown <= 0 && !mode.meleeAttacks.getChildren()[0].body.enable")
    assert page.evaluate("""() => window.targets.reduce((sum, enemy) => sum + enemy.health, 0) === 5
      && meleeTestScene().gameModeManager.activeMode.meleeAttacks.getLength() === 1""")
    page.evaluate("() => window.targets.forEach((enemy) => enemy.destroy())")

    page.keyboard.down("KeyD")
    wait(page, "s.player.anims.currentAnim?.key === 'dyn_player_run' && s.player.body.velocity.x > 20")
    page.keyboard.press("KeyE")
    wait(page, "mode.meleePlayback.sprite.visible && mode.meleePlayback.sprite.flipX === false")
    page.keyboard.up("KeyD")
    page.keyboard.down("KeyA")
    wait(page, "s.player.flipX && mode.meleePlayback.sprite.visible && !mode.meleePlayback.sprite.flipX")
    page.keyboard.press("KeyF")
    wait(page, "mode.meleePlayback.sprite.visible && mode.projectiles.getChildren().some((p) => p.active && p.body.velocity.x < 0)")
    wait(page, "!mode.meleePlayback.sprite.visible && s.player.visible && s.player.anims.isPlaying && s.player.flipX")
    page.keyboard.up("KeyA")
    wait(page, "mode.meleeCooldown <= 0 && s.player.body.blocked.down")

    page.keyboard.press("Space")
    wait(page, "s.player.body.velocity.y < 0")
    page.keyboard.press("KeyE")
    wait(page, """mode.meleePlayback.sprite.visible && mode.meleePlayback.sprite.flipX
      && mode.meleePlayback.sprite.y === s.player.y && mode.meleePlayback.sprite.x === s.player.x""")
    wait(page, "!mode.meleePlayback.sprite.visible && s.player.visible && !s.player.body.blocked.down")
    wait(page, "s.player.frame.name === s.gameConfig.assetMeta.slots.player.frames.jumpFrameIndex")
    page.evaluate("() => window.oldScene = meleeTestScene()")
    page.get_by_role("button", name="Restart preview").click()
    wait(page, "s !== window.oldScene && mode.meleePlayback && s.player.visible")
    # In-scene restarts share Phaser's texture manager, unlike a React remount.
    page.evaluate("() => { window.oldBoot = meleeTestScene()._bootId; meleeTestScene().scene.restart(); }")
    wait(page, "s._bootId > window.oldBoot && mode.meleePlayback && s.textures.exists('player_melee')")
    print("PASS desktop keyboard, live movement, airborne recovery, direction, projectile, hitbox, damage, cooldown and restart")


def exercise_mobile(page):
    fixture(page)
    page.get_by_role("button", name="Melee Attack").tap()
    wait(page, "mode.meleePlayback.sprite.visible && !s.player.visible")
    page.get_by_role("button", name="Shoot", exact=True).tap()
    wait(page, "mode.projectiles.getChildren().some((p) => p.active && p.body.velocity.x > 0)")
    wait(page, "mode.meleeCooldown <= 0 && !mode.meleePlayback.sprite.visible && s.player.visible")
    assert page.get_by_role("button", name="Melee Attack").is_visible()
    assert page.get_by_role("button", name="Shoot", exact=True).is_visible()
    print("PASS mobile touch melee, independent Shoot and locomotion recovery")


def compare_contexts(page):
    fixture(page)
    picker = page.get_by_role("combobox", name="Test character")
    for label in ["Samurai with a katana", "Knight with a sword", "Unverified equipment", "Legacy game metadata"]:
        picker.select_option(label=label)
        wait(page, f"s.gameConfig.name === '{label}' && s.player.body.blocked.down")
        page.keyboard.press("KeyE")
        wait(page, VISIBLE_SLASH)
        page.keyboard.press("KeyF")
        wait(page, "mode.projectiles.getChildren().some((p) => p.active)")
        print(f"PASS {label} keeps the original slash and independent Shoot")


def restore_saved_games(page):
    assert page.goto(ORIGIN + "/").ok
    hashes = page.evaluate("""async () => {
      const { buildMeleeFixture } = await import('/src/devtools/meleeFixture.js');
      const { encodeShareConfig } = await import('/src/game/shareLink.js');
      const { assetMeta, preloadedImages, ...config } = await buildMeleeFixture();
      const images = Object.fromEntries(await Promise.all(Object.entries(preloadedImages)
        .map(async ([slot, image]) => [slot, await (await fetch(image.src)).blob()])));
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
      const { player_melee: _unused, ...legacyImages } = images;
      const { player_melee: _clip, ...legacySlots } = assetMeta.slots;
      const { heroRef: _hero, meleeEquipment: _gear, meleeCombat: _style, ...legacyPlayer } = legacySlots.player;
      const rows = [
        ['legacy', legacyImages, { ...assetMeta, slots: { ...legacySlots, player: legacyPlayer } }],
        ['corrupt', { ...images, player_melee: new Blob(['bad image']) }, assetMeta],
        ['changed-prompt', images, assetMeta, 'A fighter carrying a sword in a forest.'],
        ['new', images, assetMeta],
      ];
      const hashes = {};
      for (const [kind, art, meta, sourcePrompt = config.sourcePrompt] of rows) {
        const id = 'melee-fixture-' + kind;
        const savedConfig = { ...config, sourcePrompt };
        tx.objectStore('games').put({
          id, schemaVersion: 2, config: savedConfig, assetMeta: meta, images: art, lastAccess: Date.now(),
        });
        hashes[kind] = encodeShareConfig({ ...savedConfig, gameId: id });
      }
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return hashes;
    }""")

    for kind, encoded in hashes.items():
        # A full navigation exercises the saved config's boot and art lookup.
        assert page.goto(f"{ORIGIN}/?fixture={kind}#config={encoded}").ok
        enter(page)
        wait(page, f"s.gameConfig.gameId === 'melee-fixture-{kind}' && s.useDynPlayer && s.player.body.blocked.down")
        if kind == "new":
            page.keyboard.press("KeyE")
            wait(page, "mode.meleePlayback?.sprite.visible")
        else:
            page.keyboard.press("KeyE")
            wait(page, VISIBLE_SLASH)
    print("PASS legacy, corrupt clip, changed prompt and approved boxer through saved-art restore")


with sync_playwright() as playwright:
    chromium = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
    browser = playwright.chromium.launch(executable_path=chromium, args=["--no-sandbox"])
    for test, mobile in [(exercise_desktop, False), (exercise_mobile, True), (compare_contexts, False), (restore_saved_games, False)]:
        context, page, posts, errors = new_page(browser, mobile=mobile)
        try:
            test(page)
            assert not errors, errors
            assert not posts, posts
        finally:
            context.close()
    browser.close()
