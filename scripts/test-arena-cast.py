"""Reproduce the same Arena frame before/after, then exercise the live encounter in Chromium."""
import argparse
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

helpers = runpy.run_path(str(Path(__file__).with_name("test-bogdan-browser.py")))
CONFIG = dict(gameName="Relais orbital", gameType="shooter", themeKey="space", layoutSeed="orbital-17",
              worldWidth=1400, worldHeight=1000, shooterEnemiesPerWave=3, shooterWaveCount=1,
              shooterEnemySpeed=85, shooterFireRange=420)
INIT = """() => {
  window.s = window.__PHASER_GAME.scene.scenes[0]; window.m = s.gameModeManager.activeMode;
  window.place = (actor,x,y) => {actor.body.reset(x,y); actor.body.setVelocity(0,0);};
  window.atRange = (actor,dx,dy) => {
    const p=s.player;
    for(let i=0;i<24;i++) {
      const a=i*Math.PI/12, x=p.x+dx*Math.cos(a)-dy*Math.sin(a), y=p.y+dy*Math.cos(a)+dx*Math.sin(a);
      if(!m.hasLineOfSight(p.x,p.y,x,y) || m.walkRects.some(r=>x>r.x-40&&x<r.x+r.width+40&&y>r.y-40&&y<r.y+r.height+40))continue;
      place(actor,x,y);return;
    }
    throw Error('No clear position in the reference scene');
  };
}"""


def launch(ctx, origin, config):
    page, paid, errors = helpers['observe_requests'](ctx, origin)
    page.add_init_script("let seed=2411; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)")
    page.on("console", lambda msg: errors.append(msg.text) if "Missing animation" in msg.text or "Texture key not found" in msg.text else None)
    page.goto(helpers["share_url"](origin, config))
    page.wait_for_function(f"{helpers['MODE']}?.currentWave === 1 && !window.__GAME_IS_TRANSITIONING")
    page.evaluate(INIT)
    return page, paid, errors


def desktop(browser, origin, folder, baseline=False):
    ctx = browser.new_context(viewport=dict(width=1024, height=640), service_workers="block")
    page, paid, errors = launch(ctx, origin, CONFIG)
    page.evaluate("""() => { s.scene.pause(); place(s.player,700,500);
      const offsets=[[-155,-90],[-204,75],[195,-45]];
      m.enemies.getChildren().forEach((e,i)=>{
        atRange(e,...offsets[i]);e.rotation=Math.atan2(s.player.y-e.y,s.player.x-e.x);
      });s.player.rotation=0; m.reticle.clear();
      if (m.sentinel) m.sentinel.update(0);
    }""")
    if folder:
        page.screenshot(path=str(folder / ("avant.png" if baseline else "apres.png")))
    if not baseline:
        assert page.evaluate("s.arenaGroundSource === 'orbital-deck' && s.player.texture.key==='arena-pilot'")
        assert page.evaluate("m.enemies.getChildren().map(e=>e.arenaRole)") == ["drone","tank","sentinel"]
        # Isolate the boss before resuming the clock: waiting for keyboard or animation
        # events on a slower machine otherwise gives the drone time to reach the player.
        page.evaluate("""() => {window.regulars=m.enemies.getChildren().slice(0,2);
          regulars.forEach(e=>e.disableBody(true,true)); window.boss=m.sentinel.fighter;
          atRange(boss,380,0); s.scene.resume();}""")
        page.keyboard.down("ArrowDown")
        page.wait_for_function("s.player.anims.currentAnim?.key==='arena-pilot-move'")
        page.keyboard.up("ArrowDown")
        page.wait_for_function("s.player.anims.currentAnim?.key==='arena-pilot-idle'")
        page.evaluate("atRange(boss,108,0)")
        page.wait_for_function("m.sentinel.phase==='charge'")
        observed=page.evaluate("({shots:m.projectiles.getLength(),hearts:m.pickups.hearts,phase:m.sentinel.phase})")
        assert observed['shots']==0 and observed['hearts']==3,observed
        if folder: page.screenshot(path=str(folder / "charge.png"))
        page.wait_for_function("m.pickups.hearts===2")
        # A second pulse must miss a player who leaves the warned area.
        page.wait_for_function("m.sentinel.phase==='charge'")
        # Pick an unobstructed cardinal direction that moves away from the boss.
        direction = page.evaluate("""() => {
          const p=s.player;
          const paths=[['ArrowLeft',-1,0],['ArrowRight',1,0],['ArrowUp',0,-1],['ArrowDown',0,1]];
          const clear=paths.filter(([,x,y])=>m.hasLineOfSight(p.x,p.y,p.x+180*x,p.y+180*y));
          clear.sort((a,b)=>(b[1]-a[1])*(p.x-boss.x)+(b[2]-a[2])*(p.y-boss.y));
          return clear[0][0];
        }""")
        page.keyboard.down(direction)
        page.wait_for_function("Math.hypot(s.player.x-boss.x,s.player.y-boss.y)>171")
        page.keyboard.up(direction)
        page.wait_for_function("m.sentinel.phase==='recover'")
        assert page.evaluate("m.pickups.hearts===2")
        page.evaluate("""() => {for(const kind of ['heart','plasma']) {
            const item=m.collectibles.getChildren().find(o=>o.pickupType===kind);
            place(item,s.player.x,s.player.y);
          }}""")
        page.wait_for_function("m.pickups.power==='plasma'")
        page.evaluate("""() => {window.fireFrames=new Set(); s.player.on('animationupdate',(anim,frame)=>{
          if(anim.key==='arena-pilot-fire')fireFrames.add(frame.textureFrame);});}""")
        page.keyboard.down("f")
        page.wait_for_function("boss.health < m.sentinel.maximum")
        page.wait_for_function("fireFrames.size >= 2")
        assert page.evaluate("m.lockedTarget===boss")
        # Re-enable the escorts before the clear check, so the boss cannot win the wave alone.
        page.evaluate("""() => { regulars.forEach((e,i)=>{e.enableBody(false,0,0,true,true);atRange(e,-240,120*i-60);}); }""")
        page.wait_for_function("!m.sentinel && s.hasWon", timeout=35000)
        page.keyboard.up("f")
    assert not paid and not errors,(paid,errors)
    ctx.close()
    print("Arena reference frame" if baseline else "Arena deck, cast, animation, evadable boss pulse, manual fire and victory OK",flush=True)


def mobile(browser, origin, folder):
    ctx = browser.new_context(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers="block")
    cfg = {**CONFIG,"shooterWaveCount":2,"shooterEnemiesPerWave":1}
    page,paid,errors=launch(ctx,origin,cfg)
    assert page.evaluate("!m.sentinel")
    page.evaluate("atRange(m.enemies.getChildren()[0],140,0)")
    page.wait_for_function("m.lockedTarget")
    fire=page.get_by_role("button",name="Fire",exact=True)
    for _ in range(2):
        page.wait_for_function("m.fireCooldown<=0")
        fire.tap()
    page.wait_for_function("m.currentWave===2 && m.sentinel")
    assert page.evaluate("m.sentinel.fighter.body.isCircle && m.pickups.hearts===3")
    if folder: page.screenshot(path=str(folder/"mobile.png"))
    page.reload()
    page.wait_for_function(f"{helpers['MODE']}?.currentWave===1")
    assert not page.evaluate(f"!!{helpers['MODE']}.sentinel")
    assert not paid and not errors,(paid,errors)
    ctx.close()
    print("Touch aim/fire, second-wave boss, fresh restart OK",flush=True)


def restored_sprites(browser, origin):
    ctx=browser.new_context(service_workers="block")
    page, paid, errors=helpers["observe_requests"](ctx,origin)
    page.goto(origin)
    page.evaluate("""async () => {
      const open=indexedDB.open('playmint-cache',1);
      open.onupgradeneeded=()=>{
        const store=open.result.createObjectStore('games',{keyPath:'id'});
        for(const field of ['promptKey','lastAccess'])store.createIndex(field,field);
      };
      const db=await new Promise((ok,fail)=>{open.onsuccess=()=>ok(open.result);open.onerror=()=>fail(open.error);});
      const blob=await (await fetch('/assets/topdown_player.svg')).blob();
      const enemy=await (await fetch('/assets/topdown_enemy.svg')).blob();
      const tx=db.transaction('games','readwrite');
      for(const complete of [true,false]){
        const images=complete?{player:blob,enemy}:{player:blob};
        tx.objectStore('games').put({id:'local-arena-'+complete,schemaVersion:1,createdAt:1,lastAccess:1,
          config:{gameType:'shooter',shooterFireRange:100},images,assetMeta:{view:'topdown',slots:{}}});
      }
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);});db.close();
    }""")
    for complete in (True,False):
        cfg={**CONFIG,"gameId":"local-arena-"+str(complete).lower(),"bossEnabled":False,
             "sourcePrompt":"Kyoto, musique traditionnelle et ambiance calme"}
        page.goto("about:blank")
        page.goto(helpers["share_url"](origin,cfg))
        page.wait_for_function(f"{helpers['SCENE']}?.useDynPlayer && {helpers['MODE']}?.currentWave===1")
        page.evaluate(INIT)
        assert page.evaluate("s.player.texture.key==='dyn_player' && m.fireRange===420 && !m.sentinel")
        textures=page.evaluate("m.enemies.getChildren().map(e=>e.texture.key)")
        assert textures == (["dyn_enemy"]*3 if complete else ["arena-drone","arena-tank","arena-drone"]),textures
        page.keyboard.press("ArrowRight")
        page.wait_for_function("performance.getEntriesByType('resource').some(r => r.name.includes('/japan-traditional') && r.responseEnd > 0)")
        page.get_by_role("button", name="Réglages audio").click()
        assert page.get_by_text("Musique · Japon · Tradition", exact=True).is_visible()
    assert not paid and not errors,(paid,errors)
    ctx.close()
    print("Saved custom sprites, partial fallback, boss opt-out and requested gameplay OK",flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin",default="http://127.0.0.1:4187")
    parser.add_argument("--baseline",action="store_true")
    parser.add_argument("--captures",type=Path)
    args=parser.parse_args()
    if urlparse(args.origin).hostname not in ("127.0.0.1","localhost"):
        parser.error("Use a local server")
    if args.captures: args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
        desktop(browser,args.origin,args.captures,args.baseline)
        if not args.baseline:
            mobile(browser,args.origin,args.captures)
            restored_sprites(browser,args.origin)
        browser.close()
