"""Verify the live Action Quest comparison on a local Vite server, without external traffic."""
import argparse
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

checks = runpy.run_path(str(Path(__file__).with_name("test-bogdan-browser.py")))
SCENE = checks["SCENE"]
STATE = """() => {
  const s = window.__PHASER_GAME.scene.scenes[0], mode = s.gameModeManager.activeMode;
  return {boot:s._bootId, hero:[s.player.x,s.player.y,s.player.body.width,s.player.body.height],
    platforms:mode.platforms.getChildren().map(p=>[p.x,p.y,p.width,p.height,p.body.width,p.body.height]),
    enemies:mode.enemies.getChildren().map(e=>[e.x,e.y,e.body.width,e.body.height,e.health]),
    movement:[mode.moveSpeed,mode.jumpForce,mode.gravity,mode.worldWidth], score:s.score};
}"""


def verify(browser, origin, folder, mobile=False):
    context = browser.new_context(viewport={"width":390 if mobile else 1024, "height":844 if mobile else 640},
                                  device_scale_factor=1, has_touch=mobile, is_mobile=mobile, service_workers="block")
    page, paid, errors = checks["observe_requests"](context, origin)
    page.on("console", lambda m: errors.append(m.text) if "Missing animation" in m.text or "Texture key not found" in m.text else None)
    writes = []
    page.on("request", lambda r: writes.append(r.url) if r.method != "GET" and "/api/" in r.url else None)
    first, other = ("encre","village") if mobile else ("village","encre")
    labels = {"village":"Village enneigé", "encre":"Forêt à l’encre"}
    page.goto(origin + "/#quest=" + first)
    page.wait_for_function(f"{SCENE}?.player?.body.blocked.down && !window.__GAME_IS_TRANSITIONING")
    def art(key):
        hero, enemy, far, floor = (("dude","fox","quest_village_sky","winter_ground_1") if key == "village" else
                                   ("quest_ink_hero","quest_ink_fox","quest_ink_paper","quest_ink_ground"))
        page.wait_for_function(f"""() => {{
          const s = {SCENE};
          return s?.player?.texture.key === '{hero}' && s.bgLayers[0].texture.key === '{far}'
            && s.floorSegments[0].texture.key === '{floor}' &&
            s.gameModeManager.activeMode.enemies.getChildren().every(e=>e.texture.key === '{enemy}' && e.anims.isPlaying);
        }}""")
        assert page.get_by_role("button", name=labels[key]).get_attribute("aria-pressed") == "true"

    art(first)
    # Freeze game time for the two evidence frames. The look selector still operates normally.
    page.evaluate(f"{SCENE}.scene.pause()")
    state = page.evaluate(STATE)
    assert len(state["platforms"]) == 4 and len(state["enemies"]) == 3 and state["movement"] == [240,600,1500,2600], state
    if folder and not mobile:
        page.screenshot(path=str(folder / (first+".png")))
    page.get_by_role("button", name=labels[other]).click()
    art(other)
    assert state == page.evaluate(STATE), (state,page.evaluate(STATE))
    if folder and not mobile:
        page.screenshot(path=str(folder / (other+".png")))
    page.evaluate(f"{SCENE}.scene.resume()")
    if mobile:
        page.get_by_role("button",name="Jump",exact=True).tap()
    else:
        page.keyboard.down("ArrowRight")
        page.wait_for_function(f"{SCENE}.player.anims.currentAnim?.key === 'quest_ink_run' && {SCENE}.player.x > 166")
        page.keyboard.down("Space")
    page.wait_for_function(f"{SCENE}.player.body.velocity.y < 0")
    if not mobile:
        page.keyboard.up("Space")
        page.keyboard.up("ArrowRight")
    page.reload()
    art(other)
    page.get_by_role("button",name=labels[first]).click()
    art(first)
    assert not paid and not writes and not errors, (paid, writes, errors)
    print("mobile" if mobile else "desktop", "both looks; same live bodies, enemies, score and physics; input and reload OK", flush=True)
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin",default="http://127.0.0.1:4173")
    parser.add_argument("--captures",type=Path)
    args = parser.parse_args()
    if urlparse(args.origin).hostname not in ("127.0.0.1","localhost"):
        parser.error("Use a local server")
    if args.captures:
        args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
        verify(browser,args.origin,args.captures)
        verify(browser,args.origin,None,mobile=True)
        browser.close()
