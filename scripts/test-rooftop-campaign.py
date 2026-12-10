"""Verify the guest rooftop share with real Phaser attacks, cover and campaign transitions."""
import argparse
import base64
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--url", required=True)
parser.add_argument("--capture", type=Path)
args = parser.parse_args()
origin = args.url.rstrip("/")
# The same compact share config used for the published rooftop comparison.
config = dict(gameName="Skyline Assault", gameType="shooter", themeKey="city",
              quickStartWorld="cyber-rooftop", worldWidth=2000, worldHeight=1500,
              progression={"levels": 3}, shooterWaveCount=6, shooterEnemiesPerWave=4,
              shooterEnemySpeed=118, layoutSeed="5w4uhexi", difficulty=4,
              sourcePrompt="a cyberpunk rooftop arena with robot enemies")
share = base64.b64encode(json.dumps(config,separators=(",",":")).encode()).decode()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium",
        args=["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    context = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,
                                  has_touch=True,service_workers="block")
    page = context.new_page()
    errors, paid = [], []
    def route(request):
        url = request.request.url
        if "/api/generate" in url:
            paid.append(url)
        if url.startswith(("data:","blob:")) or (url.startswith(origin+"/") and "/api/" not in url):
            request.continue_()
        else:
            request.abort()
    context.route("**/*",route)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(origin+"/create#config="+share)
    page.wait_for_function("window.__PHASER_GAME?.scene.getScene('GameManagerScene')?.player?.body && !window.__GAME_IS_TRANSITIONING")
    page.evaluate("""() => {
      window.s=window.__PHASER_GAME.scene.getScene('GameManagerScene');
      window.m=s.gameModeManager.activeMode;
      window.losses=0;
      const impact=m.enemyCombat.impact.bind(m.enemyCombat);
      m.enemyCombat.impact=(shot,player)=>{
        const before=s.combatHealth.hearts;
        if(shot.active && shot===window.blockedBolt && !player) window.coverBlocked=true;
        impact(shot,player);
        if(player && s.combatHealth.hearts<before) window.losses++;
      };
    }""")
    assert page.evaluate("s.player.texture.key==='dyn_player' && s.progress.levels===3 && s.progress.bossEnabled")
    if args.capture:
        args.capture.mkdir(parents=True,exist_ok=True)
    page.wait_for_function("m.enemies.getChildren().some(e=>e.encounter?.aim)",timeout=30000)
    if args.capture:
        page.screenshot(path=str(args.capture/"enemy.jpg"),quality=93)
    page.wait_for_function("window.losses>0",timeout=30000)
    assert page.evaluate("!m.projectiles.countActive(true) && m.enemyCombat.shots.getLength()>0")
    page.get_by_role("button",name="Fire",exact=True).tap()
    page.wait_for_function("m.projectiles.getLength()>0")

    # A controlled shot aimed through a real cover tile must hit the tile.
    # Run the same overlap registration and projectile physics as normal play.
    page.evaluate("""() => {
      const wall=m.cover.getChildren()[0], bolt=m.enemyCombat.shots.get();
      window.blockedBolt=bolt;
      bolt.setTexture(m.enemyCombat.texture).fireAt(wall.x-65,wall.y,wall.x+80,wall.y,200);
      bolt.body.reset(wall.x-65,wall.y);bolt.body.setVelocity(200,0);
    }""")
    page.wait_for_function("window.coverBlocked",timeout=3000)

    # Accelerate kills using the regular damage handler. The game itself must
    # spawn and advance each wave and stage, introduce the boss and grant victory.
    for wave in range(1,7):
        stage=(wave+1)//2
        page.wait_for_function("n=>m.currentWave===n&&!s.stageComplete",arg=wave)
        assert page.evaluate("([stage,wave])=>s.progress.stage===stage && !m.boss && !s.hasWon && window.__PM_CAMPAIGN.wave.number===wave",
                             [stage,1 if wave%2 else 2])
        page.evaluate("""() => {
          for(const enemy of [...m.enemies.getChildren()]){
            while(enemy.active && enemy.health>0) m.damageEnemy(enemy);
          }
        }""")
        if wave%2==0:
            page.wait_for_function("s.stageComplete")
            assert page.evaluate("m.enemyCombat.shots.countActive(true)===0 && !m.boss && !s.hasWon")
    page.get_by_text("Boss incoming",exact=False).wait_for()
    boss=page.get_by_role("progressbar",name="District Command Tank")
    boss.wait_for()
    assert page.evaluate("s.progress.stage===3 && m.boss.fighter.texture.key==='dyn_boss' && !s.hasWon")
    if args.capture:
        page.screenshot(path=str(args.capture/"boss.jpg"),quality=93)
    page.wait_for_function("(m.boss.context?.shots || m.boss.projectiles).getLength()>0",timeout=20000)
    page.evaluate("() => {const e=m.boss.fighter;while(e.active && e.health>0)m.damageEnemy(e)}")
    page.wait_for_function("s.isGameOver && s.hasWon")
    page.goto(origin+"/create")
    selector=page.locator(".mode-bubble.playable").filter(has_text="Shooter Arena")
    if selector.get_attribute("aria-pressed")!="true":
        selector.tap()
    assert page.get_by_role("textbox",name="Describe your game").input_value()==""
    page.get_by_role("button",name="Generate",exact=True).tap()
    page.wait_for_function("""() => {
      const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      return s?.progress.levels===3 && s.progress.bossEnabled &&
        s.gameModeManager?.activeMode?.enemyCombat && !window.__GAME_IS_TRANSITIONING;
    }""")
    assert not errors and not paid,(errors,paid)
    print("Guest rooftop: telegraph, enemy projectile hit, player fire, cover, 6 waves, 3 stages, named final boss and victory passed.",flush=True)
    browser.close()
