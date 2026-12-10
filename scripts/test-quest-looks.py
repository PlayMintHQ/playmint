"""Verify the live Action Quest comparison on a local Vite server, without external traffic."""
import argparse
import base64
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


def verify(browser, origin, folder, mobile=False, clip=None):
    context = browser.new_context(viewport={"width":390 if mobile else 1024, "height":844 if mobile else 640},
                                  device_scale_factor=1, has_touch=mobile, is_mobile=mobile, service_workers="block")
    page, paid, errors = checks["observe_requests"](context, origin)
    page.on("console", lambda m: errors.append(m.text) if "Missing animation" in m.text or "Texture key not found" in m.text else None)
    writes = []
    page.on("request", lambda r: writes.append(r.url) if r.method != "GET" and "/api/" in r.url else None)
    first = "boreal" if mobile else "village"
    textures = {
        "village": ("Village enneigé", "dude", "fox", "quest_village_sky", "winter_ground_1"),
        "encre": ("Forêt à l’encre", "quest_ink_hero", "quest_ink_fox", "quest_ink_paper", "quest_ink_ground"),
        "boreal": ("Diorama boréal", "quest_boreal_hero", "quest_boreal_enemy", "quest_boreal_sky", "quest_boreal_floor")
    }
    page.goto(origin + "/#quest=" + first)
    page.wait_for_function(f"{SCENE}?.player?.body.blocked.down && !window.__GAME_IS_TRANSITIONING")
    def art(key):
        label, hero, enemy, far, floor = textures[key]
        page.wait_for_function(f"""() => {{
          const s = {SCENE};
          return s?.player?.texture.key === '{hero}' && s.bgLayers[0].texture.key === '{far}'
            && s.floorSegments[0].texture.key === '{floor}' &&
            s.gameModeManager.activeMode.enemies.getChildren().every(e=>e.texture.key === '{enemy}' && e.anims.isPlaying);
        }}""")
        assert page.get_by_role("button", name=label).get_attribute("aria-pressed") == "true"

    art(first)
    # Freeze game time for the two evidence frames. The look selector still operates normally.
    page.evaluate(f"{SCENE}.scene.pause()")
    state = page.evaluate(STATE)
    assert len(state["platforms"]) == 4 and len(state["enemies"]) == 3 and state["movement"] == [240,600,1500,2600], state
    for key in ("village","encre","boreal"):
        button = page.get_by_role("button", name=textures[key][0])
        box = button.bounding_box()
        assert 0 <= box["x"] and box["x"]+box["width"] <= page.viewport_size["width"]+1, box
        button.click()
        art(key)
        assert state == page.evaluate(STATE), (key,state,page.evaluate(STATE))
        if folder:
            page.screenshot(path=str(folder / (key+("-mobile" if mobile else "")+".png")))
    page.evaluate(f"{SCENE}.scene.resume()")
    if clip:
        page.evaluate("""() => {
          const stream=document.querySelector('canvas').captureStream(24);
          window.clipParts=[]; window.clipRec=new MediaRecorder(stream, {mimeType:'video/webm;codecs=vp8'});
          clipRec.ondataavailable=e=>clipParts.push(e.data); clipRec.start();
        }""")
        page.get_by_role("button",name=textures["village"][0]).click()
        page.wait_for_timeout(900)
        page.get_by_role("button",name=textures["boreal"][0]).click()
        page.wait_for_timeout(500)
    page.wait_for_function(f"{SCENE}.player.body.blocked.down")
    if mobile:
        page.get_by_role("button",name="Jump",exact=True).tap()
    else:
        page.keyboard.down("ArrowRight")
        page.wait_for_function(f"{SCENE}.player.anims.currentAnim?.key === 'quest_boreal_run' && {SCENE}.player.x > 174")
        page.keyboard.up("ArrowRight")
        page.keyboard.down("Space")
    page.wait_for_function(f"{SCENE}.player.body.velocity.y < 0 && {SCENE}.player.frame.name === 9")
    page.keyboard.up("Space")
    page.wait_for_function(f"{SCENE}.player.body.blocked.down")
    # Listen before input to catch even a short swing on a slow rendering machine.
    page.evaluate(f"""() => {{
      window.swingFrames=[];
      {SCENE}.player.on('animationupdate',(a,f)=>{{if(a.key==='quest_boreal_swing') swingFrames.push(f.textureFrame);}});
    }}""")
    if mobile:
        page.get_by_role("button",name="Melee Attack",exact=True).tap()
    else:
        page.keyboard.press("e")
    page.wait_for_function("new Set(swingFrames).size>=2")
    if clip:
        page.wait_for_timeout(700)
        data=page.evaluate("""() => new Promise(resolve=>{
          clipRec.onstop=()=>{const r=new FileReader(); r.onload=()=>resolve(r.result.split(',')[1]);
            r.readAsDataURL(new Blob(clipParts));}; clipRec.stop();
        })""")
        clip.write_bytes(base64.b64decode(data))
    page.reload()
    art("boreal")
    page.get_by_role("button",name=textures["encre"][0]).click()
    art("encre")
    assert not paid and not writes and not errors, (paid, writes, errors)
    print("mobile" if mobile else "desktop", "three looks; identical live bodies and layout; boreal movement, sword and reload OK",flush=True)
    context.close()


def creator(browser, origin):
    ctx = browser.new_context(service_workers="block")
    page, paid, errors = checks["observe_requests"](ctx,origin)
    page.goto(origin)
    page.get_by_role("button",name="Action Quest",exact=True).click()
    choice = page.get_by_label("Décor d’Action Quest")
    choice.select_option("boreal")
    page.get_by_placeholder("e.g.",exact=False).fill("a fast winter quest")
    page.get_by_role("button",name="Generate",exact=True).click()
    page.wait_for_function(f"{SCENE}?.player?.texture.key === 'quest_boreal_hero' && !window.__GAME_IS_TRANSITIONING")
    assert page.evaluate(f"{SCENE}.gameConfig.gameType==='platformer' && {SCENE}.gameConfig.sourcePrompt === 'a fast winter quest'")
    assert not paid and not errors, (paid,errors)
    ctx.close()
    print("Guest creator and custom prompt use the bundled boreal art",flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin",default="http://127.0.0.1:4173")
    parser.add_argument("--captures",type=Path)
    parser.add_argument("--clip",type=Path)
    args = parser.parse_args()
    if urlparse(args.origin).hostname not in ("127.0.0.1","localhost"):
        parser.error("Use a local server")
    if args.captures:
        args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
        verify(browser,args.origin,args.captures,clip=args.clip)
        verify(browser,args.origin,args.captures,mobile=True)
        creator(browser,args.origin)
        browser.close()
