"""Real Phaser browser QA. Local fixtures only; network access to APIs is denied.

Keyboard is exercised on desktop and a mobile-sized touch context. Setup may
position actors or advance a distance counter; this is not an autonomous
playthrough nor a test of generated artwork. All assertions run on the real
Phaser scene, physics loop, collision handlers and asset loader.
"""
import json
import os
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ORIGIN = "http://127.0.0.1:4173"
OUT = Path(os.environ.get("PM_QA_OUTPUT", "qa-results"))
OUT.mkdir(parents=True, exist_ok=True)
S = "qaScene()"

def wait(page, expr, timeout=10000):
    page.wait_for_function(expr, timeout=timeout)

def check(page, expr, label):
    if not page.evaluate(expr):
        raise AssertionError(label)

def grounded(page):
    wait(page, f"{S}.player.body.blocked.down || {S}.player.body.touching.down")

def boot(page, mode):
    page.goto(f"{ORIGIN}/scripts/qa-fixture.html?mode={mode}", wait_until="domcontentloaded")
    wait(page, "window.qaReady >= 1 && qaScene()?.player?.body && qaScene()?.gameModeManager?.activeMode", 30000)
    check(page, f"{S}.gameConfig.gameType === {json.dumps(mode)} && !{S}.isGameOver", "scene did not start")

def quest(page):
    boot(page, "platformer")
    check(page, f"{S}.textures.exists('context-boss-dragon')", "dragon texture was not actually loaded")
    check(page, f"{S}.combatHealth.hearts===8 && {S}.progress.levels===3", "requested campaign/health not applied")
    check(page, f"{S}.gameModeManager.activeMode.exitMarker?.name==='exit-forest-marker'", "forest exit missing")
    check(page, """['heart','shield','melee','gem'].every(k=>qaScene().gameModeManager.activeMode.collectibles.getChildren().some(x=>x.rewardType===k))""", "reward types missing")
    grounded(page)
    x=page.evaluate(f"{S}.player.x")
    page.keyboard.down("ArrowRight")
    try:
        page.wait_for_function("x=>qaScene().player.x>x+15", arg=x)
        frames=set()
        for _ in range(8):
            frames.add(str(page.evaluate("qaScene().player.frame.name")))
            page.wait_for_timeout(65)
        if len(frames)<2:
            raise AssertionError("built-in walk animation did not change frame")
    finally:
        page.keyboard.up("ArrowRight")
    grounded(page)
    page.keyboard.press("Space")
    wait(page, f"{S}.player.body.velocity.y < -100")
    grounded(page)
    page.keyboard.press("e")
    wait(page, f"{S}.gameModeManager.activeMode.meleeAttacks.getChildren().some(a=>a.active && a.anims.isPlaying)")
    # Exercise health and the actual overlap callback, not just reward metadata.
    page.evaluate("""() => {const s=qaScene();s.damagePlayer();}""")
    check(page, f"{S}.combatHealth.hearts===7", "damage did not deduct one heart")
    page.evaluate("""() => {const s=qaScene(), p=s.player, item=s.gameModeManager.activeMode.collectibles.getChildren().find(x=>x.rewardType==='heart'); p.body.reset(item.x+p.x-p.body.center.x,item.y+p.y-p.body.center.y);}""")
    wait(page, f"{S}.combatHealth.hearts===8")
    page.evaluate("""() => {const s=qaScene(),p=s.player,m=s.gameModeManager.activeMode;const e=m.enemies.getChildren().find(x=>x.active);if(!e)throw Error('No enemy for combat');for(const other of m.enemies.getChildren().slice())if(other!==e)other.destroy();p.body.reset(220,s.floor.body.top-(p.body.bottom-p.y));e.body.reset(270,s.floor.body.top-(e.body.bottom-e.y));s.combatHealth.invulnerableUntil=0;window.qaEnemy=e;}""")
    wait(page, "qaEnemy.attackState?.phase==='windup'")
    wait(page, f"{S}.combatHealth.hearts<8")
    # Use the real damage and gate handlers; skip lengthy traversal by moving
    # the player into the gate overlap. Verify the campaign survives restart.
    for stage in (2,3):
        before=page.evaluate(f"{S}.score")
        page.evaluate("""() => {const s=qaScene(),m=s.gameModeManager.activeMode;for(const e of m.enemies.getChildren().slice())m.damageEnemy(e,e.health);s.combatHealth.invulnerableUntil=s.time.now+5000;window.qaExpectedHealth=s.combatHealth.hearts;const p=s.player,z=m.winZone;p.body.reset(z.x+p.x-p.body.center.x,z.y+p.y-p.body.center.y);}""")
        wait(page, f"qaReady>={stage} && {S}.progress.stage==={stage} && !{S}.stageComplete", 15000)
        check(page, f"{S}.combatHealth.hearts===qaExpectedHealth && {S}.score>={before}", "health or score lost at transition")
    page.evaluate("""() => {const s=qaScene(),m=s.gameModeManager.activeMode;for(const e of m.enemies.getChildren().slice())m.damageEnemy(e,e.health);const p=s.player,z=m.winZone;p.body.reset(z.x+p.x-p.body.center.x,z.y+p.y-p.body.center.y);}""")
    wait(page, f"{S}.gameModeManager.activeMode.boss?.active", 10000)
    check(page, f"{S}.gameModeManager.activeMode.boss.texture.key==='context-boss-dragon'", "requested dragon silently replaced")
    check(page, f"{S}.bossVitals?.hearts>0", "boss health not published")
    page.evaluate("""() => {const s=qaScene(),m=s.gameModeManager.activeMode,b=m.boss,p=s.player; p.body.reset(b.x-110,b.y);s.combatHealth.invulnerableUntil=s.time.now+10000;}""")
    wait(page, f"{S}.gameModeManager.activeMode.contextBoss?.cycle>0 || {S}.gameModeManager.activeMode.contextBoss?.phase==='attack'", 12000)
    page.evaluate("""() => {const m=qaScene().gameModeManager.activeMode;m.damageEnemy(m.boss,m.boss.health);}""")
    wait(page, f"{S}.isGameOver && {S}.hasWon")

def action_motion(page):
    boot(page, 'platformer')
    grounded(page)
    page.evaluate('qaAttachMotion()')
    wait(page, "qaScene().player._pmMotionState?.action==='idle'")
    page.keyboard.press('e')
    wait(page, "qaScene().player._pmMotionState?.action==='attack'")
    wait(page, "qaScene().player.frame.name===13 || qaScene().player.frame.name===14")
    wait(page, "qaScene().player._pmMotionState?.action==='idle'")
    page.keyboard.press('Space')
    wait(page, "qaScene().player._pmMotionState?.action==='jump'")
    wait(page, "qaScene().player.frame.name===10 || qaScene().player.frame.name===11")
    grounded(page)
    page.evaluate('qaScene().damagePlayer()')
    wait(page, "qaScene().player._pmMotionState?.action==='hurt'")
    wait(page, "qaScene().player.frame.name===15")


def action_atlas(page):
    boot(page, 'platformer')
    result=page.evaluate('qaActionAtlas()')
    assert result=={'calls':2,'generated':['player','enemy'],'reused':0,'staticRejected':True}, result


def runner(page):
    boot(page, "runner")
    grounded(page)
    check(page, f"{S}.progress.levels===2 && !{S}.isGameOver", "finite Runner did not boot")
    frames=set()
    for _ in range(7):
        frames.add(str(page.evaluate(f"{S}.player.frame.name")))
        page.wait_for_timeout(85)
    if len(frames)<2:
        raise AssertionError("Runner frames do not change")
    page.keyboard.press("Space")
    wait(page, f"{S}.player.body.velocity.y<-100")
    grounded(page)
    for stage in (1,2):
        page.evaluate("""() => {const m=qaScene().gameModeManager.activeMode;m.obstacleTimer?.remove();m.obstacleTimer=null;m.obstacles.clear(true,true);m.distance=m.finishDistance-180;}""")
        wait(page, f"{S}.gameModeManager.activeMode.finishMarker?.name==='finish-forest-marker'")
        if stage==1:
            wait(page, f"qaReady>=2 && {S}.progress.stage===2 && !{S}.stageComplete", 15000)
        else:
            wait(page, f"{S}.isGameOver && {S}.hasWon")

def shooter(page):
    boot(page, "shooter")
    check(page, f"{S}.textures.exists('context-boss-robot')", "robot texture not loaded")
    check(page, f"{S}.progress.levels===3 && {S}.combatHealth.hearts===8", "arena campaign/health mismatch")
    page.wait_for_timeout(450)
    check(page, f"{S}.gameModeManager.activeMode.projectiles.countActive(true)===0", "unexpected automatic fire")
    page.keyboard.press("f")
    wait(page, f"{S}.gameModeManager.activeMode.projectiles.countActive(true)>0")
    for stage in (1,2,3):
        page.evaluate("""() => {const s=qaScene(),m=s.gameModeManager.activeMode;s.combatHealth.invulnerableUntil=s.time.now+20000;for(const e of m.enemies.getChildren().slice())m.damageEnemy(e);for(const e of m.enemies.getChildren().slice())m.damageEnemy(e);for(const e of m.enemies.getChildren().slice())m.damageEnemy(e);}""")
        if stage<3:
            wait(page, f"{S}.progress.stage==={stage+1} && !{S}.stageComplete && {S}.gameModeManager.activeMode.currentWave==={stage+1}", 15000)
        else:
            wait(page, f"{S}.gameModeManager.activeMode.boss?.fighter?.active")
    check(page, f"{S}.gameModeManager.activeMode.boss.fighter.texture.key==='context-boss-robot'", "robot boss silently replaced")
    page.evaluate("""() => {const m=qaScene().gameModeManager.activeMode,b=m.boss.fighter;for(let i=0,n=b.health;i<n;i++)m.damageEnemy(b);}""")
    wait(page, f"{S}.isGameOver && {S}.hasWon")

def run_case(browser, mode, test, mobile):
    context=browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":1280,"height":720}, is_mobile=mobile, has_touch=mobile, service_workers="block")
    blocked=[]; errors=[]; loads=[]
    def route(r):
        url=r.request.url
        if url.startswith(ORIGIN+"/") and not url.startswith(ORIGIN+"/api/"):
            r.continue_()
        elif url.startswith(("data:","blob:")):
            r.continue_()
        else:
            blocked.append(url.split("?")[0])
            r.abort()
    context.route("**/*",route)
    page=context.new_page()
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda msg: loads.append(msg.text) if "[Phaser Preloader Error]" in msg.text else None)
    label=mode+("-mobile" if mobile else "-desktop")
    result={"case":label,"status":"PASS"}
    try:
        test(page)
        if errors or loads or blocked or page.evaluate("window.qaErrors"):
            raise AssertionError(f"browser errors: {errors}; asset errors: {loads}; blocked network: {blocked}; app errors: {page.evaluate('window.qaErrors')}")
    except Exception as e:
        result.update(status="FAIL",error=str(e),page_errors=errors,asset_errors=loads,blocked_requests=blocked)
        try:
            page.screenshot(path=str(OUT/(label+".png")))
        except Exception:
            pass
    finally:
        context.close()
    print(json.dumps(result),flush=True)
    return result

def main():
    results=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=["--no-sandbox","--disable-webgl","--autoplay-policy=user-gesture-required"])
        for mobile in (False,True):
            for mode,test in (("platformer",quest),("runner",runner),("shooter",shooter),("action-motion",action_motion),("action-atlas",action_atlas)):
                results.append(run_case(browser,mode,test,mobile))
        browser.close()
    (OUT/"report.json").write_text(json.dumps(results,indent=2))
    print(f"{sum(r['status']=='PASS' for r in results)}/{len(results)} browser cases passed",flush=True)
    return 0 if all(r["status"]=="PASS" for r in results) else 1

if __name__=="__main__":
    sys.exit(main())
