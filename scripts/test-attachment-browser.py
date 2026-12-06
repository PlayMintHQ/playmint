"""Fixture-only browser test: no external requests, no API mutations."""
import os
import shutil
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ORIGIN = os.environ.get("PLAYMINT_ATTACHMENT_TEST_URL", "http://127.0.0.1:4188").rstrip("/")
assert urlsplit(ORIGIN).hostname in ("localhost", "127.0.0.1", "::1"), "Use a local fixture build."

def check(browser, mobile):
    context = browser.new_context(viewport={"width":393 if mobile else 1280,"height":850}, is_mobile=mobile, has_touch=mobile, service_workers="block")
    mutations, errors = [], []
    def fixture(route):
        req=route.request
        url=urlsplit(req.url)
        if f"{url.scheme}://{url.netloc}" != ORIGIN:
            route.abort()
        elif url.path.startswith("/api/"):
            if req.method != "GET": mutations.append(url.path)
            route.fulfill(status=404,json={})
        else: route.continue_()
    context.route("**/*", fixture)
    page=context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    def attach(surface, textbox):
        picker=page.get_by_test_id("attachment-preview-"+surface)
        picker.locator('input[type="file"]').set_input_files({"name":"story.txt","mimeType":"text/plain","buffer":b"An icy castle with a dragon"})
        picker.get_by_role("button",name="Add excerpt to prompt").click()
        assert "An icy castle with a dragon" in textbox.input_value()
        picker.get_by_role("button",name="Remove story.txt").click()
        assert picker.get_by_role("button",name="Remove story.txt").count()==0
        picker.locator('input[type="file"]').set_input_files({"name":"bad.png","mimeType":"image/png","buffer":b"<html>"})
        picker.get_by_text("Cannot preview this file:",exact=False).wait_for()
        picker.get_by_role("button",name="Remove bad.png").click()
    for path,surface in [("/", "home"),("/create","creator")]:
        page.goto(ORIGIN+path)
        style=page.get_by_test_id("art-family-select").get_by_role("combobox",name="Art style")
        assert style.is_visible()
        assert style.locator("option").count()==4
        for family in ("retro","illustrated","cinematic","auto"):
            style.select_option(family)
            assert style.input_value()==family
        attach(surface,page.get_by_role("textbox",name="Describe your game"))
    page.goto(ORIGIN+"/create?mode=runner&prompt=forest")
    page.get_by_role("button",name="Generate",exact=True).click()
    page.wait_for_function("() => window.__PHASER_GAME?.scene.getScenes(true).some(s => s.player?.body)", timeout=30000)
    ready = page.get_by_role("button", name="Play", exact=True)
    if ready.is_visible(): ready.click()
    page.get_by_role("button",name="Quick edit game").click()
    attach("quick-edit",page.get_by_placeholder("What would you like to change?"))
    page.get_by_role("button",name="Cancel",exact=True).click()
    page.goto(ORIGIN+"/pricing")
    page.get_by_text("Review quota messages (simulated profiles)").click()
    assert page.get_by_test_id("quota-offer").count()==6
    assert not mutations and not errors,(mutations,errors)
    context.close()
    print("PASS local reference picker and quota examples", "touch" if mobile else "desktop", flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"),args=["--no-sandbox","--disable-webgl"])
        check(browser,False)
        check(browser,True)
        browser.close()
