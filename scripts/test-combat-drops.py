"""Mobile guest checks using actual deaths, pickup overlaps, weapon controls and clocks."""
import argparse
import base64
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("--url",required=True)
parser.add_argument("--out",type=Path,required=True)
parser.add_argument("--mode",choices=("shooter","platformer"))
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
origin=args.url.rstrip("/")
roof=dict(gameName="Skyline Assault",gameType="shooter",themeKey="city",quickStartWorld="cyber-rooftop",
          worldWidth=2000,worldHeight=1500,progression={"levels":3},shooterWaveCount=6,
          shooterEnemiesPerWave=4,shooterEnemySpeed=118,layoutSeed="5w4uhexi",difficulty=4,
          sourcePrompt="a cyberpunk rooftop arena with robot enemies")

def share(config):
    return base64.b64encode(json.dumps(config,separators=(",",":")).encode()).decode()

def boot(page):
    page.wait_for_function("""() => {
      const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(!s?.loot||!s.player?.body||window.__GAME_IS_TRANSITIONING)return false;
      window.s=s;window.m=s.gameModeManager.activeMode;return true;
    }""",timeout=30000)

def move_to_drop(page):
    page.evaluate("""() => {
      const p=s.player,t=window.drop.body.center;
      p.body.reset(p.x+t.x-p.body.center.x,p.y+t.y-p.body.center.y);
    }""")
    page.wait_for_function("!drop.active",timeout=4000)

def defeat(page,mode):
    page.wait_for_function("m.enemies.getChildren().some(e=>e.active && !e._dying)")
    return page.evaluate("""mode => {
      const enemy=m.enemies.getChildren().filter(e=>e.active&&!e._dying)
        .sort((a,b)=>Math.hypot(a.x-s.player.x,a.y-s.player.y)-Math.hypot(b.x-s.player.x,b.y-s.player.y))[0];
      const ordinal=s.loot.state.drops+1;
      for(let i=0,n=enemy.health;i<n;i++)m.damageEnemy(enemy);
      window.drop=s.loot.group.getChildren().find(it=>it.ordinal===ordinal);
      if(!drop?.active)throw Error('Missing defeat pickup '+ordinal);
      if(mode==='platformer'){
        const supports=[s.floor.body,...m.platforms.getChildren().map(p=>p.body)];
        if(!supports.some(b=>drop.x>b.left&&drop.x<b.right&&Math.abs(drop.y+(s.gameConfig.visualProfile==="advanced"?30:24)-b.top)<1)) throw Error('Unsupported drop');
      }else if(!m.hasLineOfSight(drop.x,drop.y,drop.x+1,drop.y+1)) throw Error('Drop inside cover');
      return drop.lootType;
    }""",mode)

def check_weapon(page,mode,weapon):
    label={'triple':'Triple Shot','rapid':'Rapid Fire','pierce':'Piercing Shot',
           'melee':'Power Sword','ember':'Ember Blade','arc':'Arc Blade'}[weapon]
    assert page.evaluate("s.loot.state.weapon")==weapon,(weapon,page.evaluate("s.loot.state"),page.evaluate("window.drop.lootType"))
    page.get_by_label("Equipped weapon").filter(has_text=label).wait_for(timeout=3000)
    if mode=='shooter':
        page.evaluate("() => {m.fireCooldown=0;for(const p of m.projectiles.getChildren())p.deactivate()}")
        page.get_by_role("button",name="Fire",exact=True).tap()
        if weapon=='triple':
            page.wait_for_function("m.projectiles.getChildren().filter(p=>p.volley).length===3")
            assert page.evaluate("new Set(m.projectiles.getChildren().filter(p=>p.volley).map(p=>p.rotation.toFixed(2))).size===3")
        elif weapon=='rapid':
            page.wait_for_function("m.fireCooldown>0 && m.fireCooldown<=Math.max(90,m.fireRate*.6)")
        else:
            page.wait_for_function("m.projectiles.getChildren().some(p=>p.hitTargets instanceof Set)")
            # Run the registered overlap handler twice on the first target, then on three more.
            result=page.evaluate("""() => {
              const targets=Array.from({length:4},(_,i)=>m.enemies.create(350+i*55,200,'dyn_enemy',0));
              targets.forEach(e=>{e.health=10;e.setScale(.22);e.body.setAllowGravity(false)});
              const shot=m.projectiles.getChildren().find(p=>p.hitTargets);
              const collider=s.physics.world.colliders.getActive().find(c=>c.object1===m.projectiles&&c.object2===m.enemies);
              for(const e of [targets[0],...targets])collider.collideCallback(shot,e);
              const hp=targets.map(e=>e.health);targets.forEach(e=>e.destroy());return hp;
            }""")
            assert result==[9,9,9,10],result
    else:
        # Isolate blade damage from the independent sword boost placed on some platforms.
        page.evaluate("() => {m.powerSwordUntil=0;m.meleeCooldown=0}")
        page.get_by_role("button",name="Melee Attack",exact=True).tap()
        page.wait_for_function("m.meleeAttacks.getChildren().some(a=>a.weapon===s.loot.state.weapon)")
        result=page.evaluate("""weapon=>{
          const a=m.meleeAttacks.getChildren().find(a=>a.weapon===weapon);
          const x=s.player.x,y=Math.min(...m.platforms.getChildren().map(p=>p.body.top))-130;
          const targets=Array.from({length:3},(_,i)=>m.enemies.create(x+i*50,y,'dyn_enemy',0));
          targets.forEach(e=>{e.setScale(.5);e.body.setAllowGravity(false);e.body.moves=false;e.health=10;e.body.updateFromGameObject()});
          m.hitWithBlade(targets[0],a);window.bladeTargets=targets;
          if(weapon==='ember'){
            window.burnHealth=null;
            // Burns use Phaser delta. Sample after both 600 ms ticks on
            // that same clock, including on slow software-rendered devices.
            s.time.delayedCall(1500,()=>{window.burnHealth=targets[0].health});
          }
          return targets.map(e=>e.health);
        }""",weapon)
        assert result==({'arc':[9,9,9],'melee':[8,10,10],'ember':[9,10,10]}[weapon]),result
        if weapon=='ember':
            page.wait_for_function("burnHealth!==null",timeout=20000)
            assert page.evaluate("burnHealth")==7
        page.evaluate("bladeTargets.forEach(e=>e.destroy())")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    for mode in ([args.mode] if args.mode else ['shooter','platformer']):
        ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,service_workers="block")
        page=ctx.new_page()
        page.set_default_timeout(10000)
        errors=[];paid=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def route(r):
            u=r.request.url
            if '/api/generate' in u:paid.append(u)
            if (u.startswith(origin+'/') and '/api/' not in u) or u.startswith(('data:','blob:')):r.continue_()
            else:r.abort()
        ctx.route("**/*",route)
        if mode=='shooter':
            page.goto(origin+"/create#config="+share(roof))
        else:
            page.goto(origin+"/create")
            page.locator(".mode-bubble.playable").filter(has_text="Action Quest").tap()
            page.locator(".pm-visual-profile").filter(has_text="Advanced").tap()
            page.get_by_role("textbox",name="Describe your game").fill("Forest with spiders, 6 enemies")
            page.get_by_role("button",name="Generate",exact=True).tap()
        boot(page)
        if mode=='platformer':
            config=page.evaluate("""() => {const g=s.gameConfig;
              return Object.fromEntries(['gameName','gameId','sourcePrompt','gameType','themeKey','visualProfile','advancedLibraryRevision','worldWidth','worldHeight','layoutArray','actionEnemyCount','actionWalkSpeed','actionJumpHeight','actionGravity','playerHearts','difficulty','progression'].filter(k=>g[k]!==undefined).map(k=>[k,g[k]]));}""")
            assert config.get('gameId') and config.get('layoutArray') and config.get('visualProfile')=='advanced',config.keys()
            (args.out/'quest.json').write_text(json.dumps(config,separators=(',',':')))
        (args.out/'arena.json').write_text(json.dumps(roof,separators=(',',':')))
        page.evaluate("s.combatHealth.invulnerableUntil=s.time.now+500000")
        found=[]
        for typ in (['triple','energy','rapid','energy','pierce'] if mode=='shooter' else ['melee','energy','ember','energy','arc']):
            if len(found)==1:page.evaluate("s.combatHealth.hearts=s.combatHealth.max-1;s.publishHealth()")
            if len(found)==3:page.evaluate("s.combatHealth.shield=false;s.publishHealth()")
            actual=defeat(page,mode)
            assert typ==actual,(typ,actual)
            print(mode,actual,flush=True)
            if not found:
                page.evaluate("""()=>{const p=s.player, t=drop.body.center;
                  const dx=t.x>m.worldWidth/2?-125:125;
                  p.body.reset(p.x+t.x+dx-p.body.center.x,p.y+t.y-p.body.center.y);
                  s.cameras.main.centerOn(p.x,p.y); }""")
                page.wait_for_function("s.loot.caption.visible && !s.cameras.main.fadeEffect.isRunning")
                page.wait_for_timeout(280)
                page.screenshot(path=str(args.out/(mode+'-drop.jpg')),quality=93)

            move_to_drop(page)
            if typ=='energy':
                assert page.evaluate("s.combatHealth.hearts===s.combatHealth.max")
                if len(found)==3:assert page.evaluate("s.combatHealth.shield")
            else:
                check_weapon(page,mode,typ)
                if len(found)==2:
                    page.screenshot(path=str(args.out/(mode+'-equipped.jpg')),quality=93)
            found.append(actual)
        # Equipped timer freezes on pause, survives a stage and expires in play.
        before=page.evaluate("""()=>{window.dispatchEvent(new CustomEvent('toggle-pause-game',{detail:{isPaused:true}}));return s.loot.state.remaining}""")
        page.wait_for_timeout(250)
        assert before==page.evaluate("s.loot.state.remaining")
        page.evaluate("window.dispatchEvent(new CustomEvent('toggle-pause-game',{detail:{isPaused:false}}))")
        if mode=='platformer':
            page.evaluate("() => {window.previousLoot=s.loot;s.completeStage()}")
            page.wait_for_function("s.progress.stage===2 && s.loot!==previousLoot && s.loot?.state.weapon==='arc' && !s.stageComplete")
        page.evaluate("s.loot.state.remaining=160")
        page.wait_for_function("!s.loot.state.weapon")
        assert not errors and not paid,(errors,paid)
        print(mode,found,'health, shield, weapon effects, timer and input passed',flush=True)
        ctx.close()
    browser.close()
