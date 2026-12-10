"""Run against the isolated compiled preview (PM_ART_PREVIEW=1 npm run build).
No provider traffic is allowed. Output screenshots and machine-readable samples."""
import argparse
import json
import time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--url", required=True)
parser.add_argument("--out", type=Path, required=True)
parser.add_argument("--chromium", default="/usr/bin/chromium")
parser.add_argument("--mobile-only", action="store_true")
parser.add_argument("--webgl", action="store_true")
parser.add_argument("--market", action="store_true", help="Exercise the mobile city regression across modes and a warm paraphrase.")
parser.add_argument("--cyborgs", action="store_true", help="Exercise cast-led guest prompts and unavailable art on mobile.")
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
origin = args.url.rstrip("/")
scene = "window.__PHASER_GAME?.scene.getScene('GameManagerScene')"
labels = {"platformer":"Action Quest", "runner":"Runner", "shooter":"Shooter Arena"}
cases = [
    ("platformer","Space world aliens","quest"),
    ("runner","Space world aliens","runner"),
    ("shooter","Space world aliens","arena"),
    ("runner","Forest with spiders at night","forest"),
    ("platformer","Monde spatial avec des extraterrestres","paraphrase"),
    ("runner","Space world aliens with crystals","crystals"),
    ("shooter","Space world aliens at night","orbital-night"),
    ("runner","Space world aliens","repeat"),
]
mobile = [("runner","Glacier with spiders","ice"),("shooter","Volcanic world with skeletons","lava")]
if args.market:
    city = "African city and monsters"
    cases = []
    mobile = [(mode,city,"market-"+mode) for mode in ("runner","platformer","shooter")]
    mobile.append(("runner","Ville africaine avec des monstres","market-warm"))
if args.cyborgs:
    cases = []
    mobile = [(mode,"Cyborg war","cyborg-"+mode) for mode in ("shooter","platformer","runner")]
    mobile.append(("shooter","Guerre des cyborgs","cyborg-warm"))
samples = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium,args=["--no-sandbox"]+(["--enable-unsafe-swiftshader","--use-angle=swiftshader"] if args.webgl else ["--disable-webgl"]))
    for touch,sequence in [(False,cases),(True,mobile)]:
        if not sequence or args.mobile_only and not touch:continue
        context = browser.new_context(viewport={"width":390,"height":844} if touch else {"width":1280,"height":800},
                                      is_mobile=touch,has_touch=touch,service_workers="block")
        # Same cache-only setting as the baseline on desktop. Phone uses defaults.
        if not touch:context.add_init_script("localStorage.setItem('PM_FORCE_CACHE','1')")
        errors,providers = [],[]
        def route(r):
            u=urlsplit(r.request.url)
            if r.request.url.startswith(origin+"/") and not u.path.startswith("/api/"):r.continue_()
            elif u.scheme in ("data","blob"):r.continue_()
            else:
                if u.hostname!="fonts.googleapis.com":providers.append(u.path)
                r.abort()
        context.route("**/*",route)
        page=context.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        for mode,prompt,name in sequence:
            page.goto(origin+"/create")
            button=page.locator(".mode-bubble.playable").filter(has_text=labels[mode]).first
            if button.get_attribute("aria-pressed")!="true":button.click()
            page.locator(".pm-visual-profile").filter(has_text="Advanced").click()
            page.locator("textarea,input[placeholder]").filter(visible=True).first.fill(prompt)
            start=time.perf_counter()
            page.get_by_role("button",name="Generate",exact=True).click()
            page.wait_for_function(f"{scene}?.gameConfig?.assetMeta?.advancedWorld && {scene}?.player?.body",timeout=20000)
            boot=round((time.perf_counter()-start)*1000)
            page.wait_for_function("!window.__GAME_IS_TRANSITIONING",timeout=15000)
            if mode=="runner":
                page.wait_for_function(f"{scene}.gameModeManager.activeMode.obstacles.getChildren().some(o=>o.active && o.x>120 && o.x<{scene}.scale.width-30)",timeout=9000)
            if touch and mode=="runner":
                page.get_by_role("button",name="Jump",exact=True).tap()
                page.wait_for_function(f"{scene}.player.body.velocity.y < -15",timeout=3000)
                page.screenshot(path=str(args.out/(name+".jpg")),quality=89)
            if touch and mode=="shooter":
                page.get_by_role("button",name="Fire",exact=True).tap()
            row=page.evaluate("""async()=>{const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),g=s.gameConfig,a=g.assetMeta;
              const enemy=()=>{const m=s.gameModeManager.activeMode;return (m.obstacles||m.enemies)?.getChildren().find(x=>x.active)};
              const dt=[],frames=new Set(),enemyFrames=new Set();let last;
              await new Promise(resolve=>{function tick(){const t=performance.now();if(last)dt.push(t-last);last=t;
                frames.add(s.player.frame.name);enemyFrames.add(enemy()?.frame?.name);
                if(dt.length===40){s.game.events.off('poststep',tick);resolve()}}
                s.game.events.on('poststep',tick)});
              dt.sort((a,b)=>a-b);
              return {mode:g.gameType,prompt:g.sourcePrompt,profile:g.visualProfile,substitution:g.quickStartWorld,
                id:g.gameId,world:a.advancedWorld.brief.environment,
                slots:Object.fromEntries(Object.entries(a.slots).map(([role,asset])=>[role,asset.id])),
                groundTexture:s.arenaFloor?.texture?.key,source:a.advancedWorld.sources,run:a.run.tier,
                artMs:a.run.elapsedMs,estUsd:a.cost.estUsd,calls:a.cost.calls.length,
                renderer:s.game.renderer.type,player:s.player.texture.key,foe:enemy()?.texture.key,
                playerFrames:frames.size,enemyFrames:enemyFrames.size,p50Ms:dt[19],p95Ms:dt[37]};}""")
            assert row["mode"]==mode and row["prompt"]==prompt and row["profile"]=="advanced",row
            assert row["substitution"] is None and row["player"]=="dyn_player" and row["calls"]==0,row
            if args.market:
                view="top" if mode=="shooter" else "side"
                assert row["world"]=="sahel" and row["slots"]["player"]=="traveler-"+view,row
                assert row["slots"]["enemy"]=="kilnbeast-"+view and row["estUsd"]==0,row
                assert row["foe"]==("dyn_obstacle" if mode=="runner" else "dyn_enemy"),row
                assert row["enemyFrames"]>1 and row["playerFrames"]>1,row
                if mode=="shooter":assert row["groundTexture"]=="dyn_bg_far",row
                if name=="market-warm":assert row["run"]=="exact",row
            if args.cyborgs:
                view="top" if mode=="shooter" else "side"
                assert row["slots"]["player"]=="cyborg-scout-"+view and row["slots"]["enemy"]=="cyborg-"+view,row
                assert row["world"]==("rooftop" if mode=="shooter" else "neoncity"),row
                assert row["foe"]==("dyn_obstacle" if mode=="runner" else "dyn_enemy"),row
                assert row["enemyFrames"]>1 and row["playerFrames"]>1 and row["estUsd"]==0,row
                if name=="cyborg-warm":assert row["run"]=="exact",row
                if mode=="shooter":
                    page.wait_for_function(f"{scene}.gameModeManager.activeMode.enemies.getChildren().some(e=>e.active && e.encounter?.weapon?.ranged)")
                if name in ("cyborg-platformer","cyborg-shooter"):
                    page.screenshot(path=str(args.out/(name+".jpg")),quality=89)
            if name in ("quest","runner","arena","forest","lava","market-platformer","market-shooter"):
                # Capture a live frame before the unattended Runner reaches the player.
                page.screenshot(path=str(args.out/(name+".jpg")),quality=89)
            if args.webgl:assert row["renderer"]==2,row
            row.update(sample=name,touch=touch,bootMs=boot)
            samples.append(row)
            print(name,row["source"],boot,flush=True)
        if args.cyborgs:
            page.goto(origin+"/create?profile=advanced")
            arena=page.locator(".mode-bubble.playable").filter(has_text="Shooter Arena")
            if arena.get_attribute("aria-pressed")!="true":arena.tap()
            prompt_box=page.get_by_role("textbox",name="Describe your game")
            unavailable="Cyborg war in a submerged opal observatory"
            prompt_box.fill(unavailable)
            page.get_by_role("button",name="Generate",exact=True).tap()
            issue=page.get_by_role("alert").filter(has_text="opal observatory")
            issue.wait_for()
            message=issue.inner_text()
            assert "artwork" in message and "background_far" not in message and "compatible cover" not in message,message
            assert prompt_box.input_value()==unavailable and not page.locator(".pm-toast").count()
            assert prompt_box.get_attribute("aria-describedby")==issue.get_attribute("id")
            prompt_box.fill("Cyborg war")
            issue.wait_for(state="hidden")
        if not touch:
            page.goto(origin+"/create")
            page.locator(".mode-bubble.playable").filter(has_text="Action Quest").click()
            page.locator(".pm-visual-profile").filter(has_text="Advanced").click()
            page.locator("textarea,input[placeholder]").filter(visible=True).first.fill("Space with blue dragons")
            page.get_by_role("button",name="Generate",exact=True).click()
            page.get_by_text("Missing compatible art:",exact=False).wait_for()
            assert not page.locator("canvas").count()
        assert not errors and not providers,(errors,providers)
        context.close()
    browser.close()
(args.out/"benchmark.json").write_text(json.dumps(samples,indent=2)+"\n")
