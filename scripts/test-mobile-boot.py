"""Mobile guest boot regressions. Run against the compiled art preview."""
import argparse
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--url", required=True)
parser.add_argument("--chromium", default="/usr/bin/chromium")
parser.add_argument("--capture", type=Path, help="Save the live, empty-prompt Shooter Arena result.")
args = parser.parse_args()
origin = args.url.rstrip("/")
scene = "window.__PHASER_GAME?.scene.getScene('GameManagerScene')"

# Install after navigation: Phaser's initial capability probe has already run.
context_override = """policy => {
  const original = HTMLCanvasElement.prototype.getContext;
  window.allowRenderer = () => { HTMLCanvasElement.prototype.getContext = original; };
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if (type.includes('webgl') || (policy === 'none' && type === '2d' && args[0]?.alpha === false)) return null;
    return original.call(this, type, ...args);
  };
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium,
        args=["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    for mode, policy in [("Runner","normal"),("Runner","canvas"),("Action Quest","none"),("Shooter Arena","delayed")]:
        context = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,
                                      has_touch=True,service_workers="block")
        page = context.new_page()
        errors, paid = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        def route(r):
            url = r.request.url
            path = urlsplit(url).path
            if path == "/api/generate":
                paid.append(path)
                r.abort()
            elif url.startswith(origin+"/") or url.startswith(("blob:","data:")):
                r.continue_()
            else:
                r.abort()
        context.route("**/*",route)
        page.goto(origin+"/create")
        button = page.get_by_role("button",name="Generate",exact=True)
        mode_button = page.locator(".mode-bubble.playable").filter(has_text=mode)
        if mode_button.get_attribute("aria-pressed") != "true":
            mode_button.tap()
        field = page.get_by_role("textbox",name="Describe your game")
        assert field.input_value() == ""
        if policy == "normal":
            page.locator(".pm-visual-profile").filter(has_text="Advanced").tap()
            field.fill("   ")
            button.tap()
            page.get_by_text("Enter a description to test Advanced.",exact=True).wait_for()
            assert not page.locator("canvas").count() and button.is_enabled()
            page.locator(".pm-visual-profile").filter(has_text="Standard").tap()
            field.fill("")
        if policy in ("canvas","none"):
            page.evaluate(context_override, policy)
        if policy == "delayed":
            # The loader will complete normally. Delay the first-frame signal
            # to verify the creator remains visible and a cancelled run stays cancelled.
            page.evaluate("""() => window.addEventListener('playmint-first-frame', e => {
                e.stopImmediatePropagation();
                window.delayedRun = e.detail;
            }, {capture:true, once:true})""")
        button.tap()
        if policy == "none":
            page.get_by_role("alert").filter(has_text="game display").wait_for(timeout=15000)
            assert button.is_enabled() and field.input_value() == ""
            assert mode_button.get_attribute("aria-pressed") == "true"
            page.evaluate("window.allowRenderer()")
            button.tap()
        if policy == "delayed":
            back = page.get_by_role("button",name="Back to creator")
            page.wait_for_function("Boolean(window.delayedRun)",timeout=15000)
            page.wait_for_timeout(2400)
            assert back.is_visible() and page.evaluate("window.__GAME_IS_TRANSITIONING")
            back.tap()
            page.wait_for_function("!window.__GAME_IS_TRANSITIONING")
            page.evaluate("window.dispatchEvent(new CustomEvent('playmint-first-frame',{detail:window.delayedRun}))")
            assert button.is_enabled() and field.input_value() == ""
            button.tap()
        page.wait_for_function(f"{scene}?.player?.body && !window.__GAME_IS_TRANSITIONING",timeout=20000)
        game = page.evaluate(f"()=>({{mode:{scene}.gameConfig.gameType, renderer:{scene}.game.renderer.type}})")
        assert game["mode"] == {"Runner":"runner","Action Quest":"platformer","Shooter Arena":"shooter"}[mode],game
        assert game["renderer"] == (1 if policy=="canvas" else 2),game
        assert not errors and not paid,(errors,paid)
        print(mode,policy,game,flush=True)
        if mode=="Shooter Arena":
            art=page.evaluate("""()=>{const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),m=s.gameModeManager.activeMode;
              return [s.gameConfig.assetMeta.artSet,s.arenaFloor.texture.key,s.player.texture.key,
                m.enemies.getChildren().some(e=>e.texture.key==='dyn_heavy'),m.cover.getChildren()[0].texture.key]}""")
            assert art==["cyber-rooftop-v1","dyn_bg_far","dyn_player",True,"dyn_cover"],art
            # A tap can finish within one Phaser frame on a busy phone.
            page.evaluate("""() => {
                for (const state of ['down','up']) {
                    window.dispatchEvent(new CustomEvent('game-input', {detail:{action:'shoot',state}}));
                }
            }""")
            page.wait_for_function(f"{scene}.gameModeManager.activeMode.projectiles.getChildren().length > 0")
        if mode=="Shooter Arena" and args.capture:
            page.screenshot(path=str(args.capture),quality=89)
        context.close()
    browser.close()
