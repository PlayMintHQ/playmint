"""Exercise the real arcade overlaps and input paths on the local, cache-only preview."""
import argparse
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

helpers = runpy.run_path(str(Path(__file__).with_name("test-bogdan-browser.py")))
SCENE = helpers["SCENE"]
MODE = helpers["MODE"]
SETUP = """() => {
  window.s = window.__PHASER_GAME.scene.scenes[0];
  window.m = s.gameModeManager.activeMode;
  window.items = () => (m.collectibles || m.coins).getChildren();
  window.placeAtPlayer = item => item.body.reset(s.player.body.center.x, s.player.body.center.y);
  window.take = type => placeAtPlayer(items().find(o => o.active && o.pickupType === type));
}"""


def capture(page, folder, name):
    if folder:
        page.screenshot(path=str(folder / (name + ".png")))


def quest(page, origin, folder):
    page.goto(origin + "/#quest=village")
    page.wait_for_function(f"{MODE}?.pickups && {SCENE}.player.body.blocked.down")
    page.evaluate(SETUP)
    assert page.evaluate("m.pickups.hearts") == 3
    assert page.evaluate("items().some(o=>o.pickupType === 'heart')")
    # Walk into the first actual route item, then use touch input on the new fire button.
    page.keyboard.down("ArrowRight")
    page.wait_for_function("m.pickups.power === 'ember'", timeout=6000)
    page.keyboard.up("ArrowRight")
    assert page.get_by_role("button", name="Shoot", exact=True).is_visible()
    page.get_by_role("button", name="Shoot", exact=True).tap()
    page.wait_for_function("m.projectiles.getChildren().some(p => p.texture.key === 'fireball' && p.damage === 2)")
    capture(page, folder, "quest")
    # Freeze patrol movement for repeatable collisions and the full wall-clock expiry.
    page.evaluate("""() => {m.enemies.getChildren().forEach(e => e.disableBody(true,true));}""")
    page.evaluate("window.dispatchEvent(new CustomEvent('toggle-pause-game',{detail:{isPaused:true}}))")
    time_left = page.evaluate("m.pickups.remaining")
    page.wait_for_timeout(450)
    assert time_left == page.evaluate("m.pickups.remaining")
    page.evaluate("window.dispatchEvent(new CustomEvent('toggle-pause-game',{detail:{isPaused:false}}))")
    page.wait_for_function("m.pickups.power === null", timeout=25000)
    assert not page.get_by_role("button",name="Shoot",exact=True).is_visible()
    page.evaluate("""() => { const e=m.enemies.getChildren()[0]; e.enableBody(true,s.player.x,s.player.y,true,true);
      e.body.reset(s.player.body.center.x,s.player.body.center.y); }""")
    page.wait_for_function("m.pickups.hearts === 2")
    page.evaluate("m.enemies.getChildren()[0].disableBody(true,true)")
    page.evaluate("take('heart')")
    page.wait_for_function("m.pickups.hearts === 3")
    page.evaluate("take('blade')")
    page.wait_for_function("m.pickups.power === 'blade'")
    page.evaluate("""() => {window.foe=m.enemies.getChildren()[0]; foe.health = 3;
      foe.enableBody(true,s.player.x + 72,s.player.body.center.y,true,true);
      foe.body.setAllowGravity(false); foe.body.setVelocity(0,0);
    }""")
    page.keyboard.press("e")
    page.wait_for_function("foe.health === 1 && m.meleeAttacks.getChildren().some(a=>a.damage === 2 && a.scaleX === 1.8)")
    page.reload()
    page.wait_for_function(f"{MODE}?.pickups.hearts === 3 && {MODE}.pickups.power === null")
    print("Action Quest: walking pickup, touch fire, pause, natural expiry, healing, blade and fresh run",flush=True)


def runner(page, origin, folder):
    url = helpers["share_url"](origin,dict(gameName="Piste polaire",gameType="runner",themeKey="ice",runSpeed=300))
    page.goto(url)
    page.wait_for_function(f"{MODE}?.coins")
    page.evaluate(SETUP)
    page.wait_for_function("items().some(o=>o.pickupType === 'magnet')",timeout=12000)
    # Keep the naturally approaching first magnet; move the obstacle away only
    # after pickup so its collision can be tested independently below.
    page.wait_for_function("m.pickups.power === 'magnet'",timeout=15000)
    page.evaluate("""() => {m.obstacleTimer.paused=true; m.obstacles.clear(true,true);
      const c=m.coins.create(s.player.body.center.x+85,s.player.body.center.y-55,'coin');
      c.body.setAllowGravity(false); window.testCoin=c; window.beforeScore=s.score;
    }""")
    page.wait_for_function("testCoin.attracted || !testCoin.active")
    page.wait_for_function("!testCoin.active && s.score >= beforeScore+25")
    page.evaluate("""() => {const missing = 4 - m.obstacleCount;
      for (let i=0; i<missing; i++) m.spawnObstacle();
      take('shield');}""")
    page.wait_for_function("m.pickups.shield")
    capture(page,folder,"runner")
    page.evaluate("""() => {window.hit=m.obstacles.getFirstAlive(); hit.body.reset(s.player.x,s.player.body.bottom); }""")
    page.wait_for_function("!m.pickups.shield && !hit.active && !s.isGameOver")
    page.evaluate("""() => {m.spawnObstacle(); const o=m.obstacles.getChildren().at(-1);o.body.reset(s.player.x,s.player.body.bottom);}""")
    page.wait_for_function("s.isGameOver")
    print("Runner: natural magnet, coin attraction and score, shield absorbs exactly one obstacle",flush=True)


def arena(page, origin, folder):
    cfg=dict(gameName="Arène orbitale",gameType="shooter",themeKey="space",worldWidth=1400,worldHeight=1000,
             shooterEnemySpeed=40,shooterFireRange=500)
    page.goto(helpers["share_url"](origin,cfg))
    page.wait_for_function(f"{MODE}?.collectibles?.getLength() === 3")
    page.evaluate(SETUP)
    assert page.evaluate("items().every(o=>!m.coverRects.some(r=>r.contains(o.x,o.y)))")
    capture(page,folder,"arena")
    page.evaluate("take('spread')")
    page.wait_for_function("m.pickups.power === 'spread'")
    page.wait_for_timeout(600)
    assert page.evaluate("m.projectiles.getLength()") == 0
    page.keyboard.press("f")
    page.wait_for_function("m.projectiles.getLength() === 3")
    page.evaluate("""() => { const e=m.enemies.getChildren()[0];
      e.body.reset(s.player.x,s.player.y); }""")
    page.wait_for_function("m.pickups.hearts === 2")
    page.evaluate("m.enemies.getChildren()[0].body.reset(s.player.x+220,s.player.y)")
    page.evaluate("take('heart')")
    page.wait_for_function("m.pickups.hearts === 3")
    page.evaluate("take('plasma')")
    page.wait_for_function("m.pickups.power === 'plasma' && m.fireCooldown <= 0")
    page.keyboard.press("f")
    page.wait_for_function("m.projectiles.getChildren().some(p=>p.damage===2 && p.texture.key==='laser')")
    # End the timed effect using game-time and prove a recycled shot returns to base damage.
    page.evaluate("""() => {m.pickups.update(10000); m.projectiles.getChildren().forEach(p=>p.deactivate());}""")
    page.wait_for_function("m.fireCooldown<=0 && !m.pickups.power")
    page.keyboard.press("f")
    page.wait_for_function("m.projectiles.getChildren().some(p=>p.active && p.damage===1 && p.texture.key==='projectile')")
    page.evaluate("m.enemies.clear(true,true)")
    page.wait_for_function("m.currentWave === 2 && items().length === 3")
    # Hold a single real enemy in contact. Recovery must span many physics frames.
    page.evaluate("""() => {const e=m.enemies.getChildren()[0];
      s.events.on('preupdate',()=>{if (e.active && !s.isGameOver) e.body.reset(s.player.x,s.player.y);});}""")
    page.wait_for_function("m.pickups.hearts === 2")
    page.wait_for_timeout(300)
    assert page.evaluate("m.pickups.hearts === 2 && !s.isGameOver")
    page.wait_for_function("m.pickups.hearts === 0 && s.isGameOver",timeout=12000)
    print("Shooter Arena: safe supplies, manual triple shot, heal, plasma, base fire, waves, recovery and last heart",flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin",default="http://127.0.0.1:4175")
    parser.add_argument("--captures",type=Path)
    parser.add_argument("--mode",choices=("quest","runner","arena"),help="Check a single mode")
    args=parser.parse_args()
    if urlparse(args.origin).hostname not in ("127.0.0.1","localhost"):
        parser.error("Use a local server")
    if args.captures: args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
        for check in [quest,runner,arena]:
            if args.mode and check.__name__ != args.mode: continue
            mobile=check is quest
            ctx=browser.new_context(viewport={"width":390 if mobile else 1024,"height":844 if mobile else 640},
                                    has_touch=mobile,is_mobile=mobile,service_workers="block")
            page,paid,errors=helpers["observe_requests"](ctx,args.origin)
            check(page,args.origin,args.captures)
            assert not paid and not errors,(paid,errors)
            ctx.close()
        browser.close()
