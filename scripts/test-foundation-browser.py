"""Verify the guest creator, including a handoff with a contradictory prompt."""
import os
import shutil
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ORIGIN = os.environ.get("PLAYMINT_AUDIO_TEST_URL", "http://127.0.0.1:4188").rstrip("/")

def check(browser, mobile):
    context = browser.new_context(viewport={"width": 393 if mobile else 1280, "height": 850},
                                  is_mobile=mobile, has_touch=mobile, service_workers="block")
    posts, errors = [], []
    def fixture(route):
        req = route.request
        url = urlsplit(req.url)
        if f"{url.scheme}://{url.netloc}" != ORIGIN:
            route.abort()
        elif url.path.startswith("/api/"):
            if req.method != "GET":
                posts.append(url.path)
            route.fulfill(status=404, json={})
        else:
            route.continue_()
    context.route("**/*", fixture)
    context.add_init_script("localStorage.setItem('PM_FORCE_CACHE','1')")
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(ORIGIN + "/?mode=football-lite&prompt=neon")
    assert page.get_by_role("button", name="Generate", exact=True).is_disabled()
    assert page.get_by_role("button", name="Quick Start", exact=True).is_disabled()
    page.get_by_role("button", name="Action Quest Explore").click()
    assert page.get_by_role("button", name="Generate", exact=True).is_enabled()
    for slug, label, internal, prompt in [
        ("runner","Runner Dodge","runner","a shooter in a forest"),
        ("action-quest","Action Quest Explore","platformer","an endless runner on ice"),
        ("shooter-arena","Shooter Arena Survive","shooter","a platformer in a forest"),
    ]:
        page.goto(ORIGIN + "/create?mode=" + slug + "&prompt=" + prompt)
        assert page.get_by_role("button", name=label).get_attribute("aria-pressed") == "true"
        assert page.get_by_role("textbox", name="Describe your game").input_value() == prompt
        page.get_by_role("button", name="Generate", exact=True).click()
        page.wait_for_function("""type => window.__PHASER_GAME?.scene.getScenes(true)
          .some(s => s.gameConfig?.gameType === type && s.gameModeManager?.activeMode && s.player?.body)""",
                               arg=internal, timeout=30000)
        page.wait_for_function("() => document.querySelector('canvas')?.getBoundingClientRect().width > 0")
    assert not posts and not errors, (posts, errors)
    context.close()
    print("PASS guest handoff, blocked unavailable mode, three playable prompts and zero API mutations", "touch" if mobile else "desktop", flush=True)

if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox", "--disable-webgl"])
        check(browser, False)
        check(browser, True)
        browser.close()
