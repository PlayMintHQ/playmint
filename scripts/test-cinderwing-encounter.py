"""Reopen the volcanic guest quest, apply the reported edit and capture the actual encounter."""
import argparse, base64, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--baseline')
parser.add_argument('--out',type=Path,required=True)
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
source=Path(__file__).resolve().parents[1]/'public/examples/volcanic-ninjas.html'
payload=re.search(r'#config=([^"]+)',source.read_text())[1]
config=json.loads(base64.b64decode(payload))
config['sourcePrompt']='Volcanic world'
config['gameName']='Cinderwing'
share=base64.b64encode(json.dumps(config,separators=(',',':')).encode()).decode()

def boot(page,level):
    page.wait_for_function("""level=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
        if(!sc?.gameConfig.assetMeta?.advancedWorld || !sc.player?.body || !sc.loot ||
          sc.progress.stage!==level || sc.stageComplete || window.__GAME_IS_TRANSITIONING)return false;
        window.s=sc;window.m=sc.gameModeManager.activeMode;return !!m.enemies?.countActive(true)}""",arg=level,timeout=30000)
    page.evaluate("s.combatHealth.invulnerableUntil=s.time.now+500000")

def ninja_edit(page):
    page.get_by_role('button',name='Quick Edit',exact=True).tap()
    dialog=page.get_by_role('dialog',name='Quick edit')
    dialog.get_by_role('textbox').fill('Replace enemies with ninjas')
    dialog.get_by_role('button',name='Apply',exact=True).tap()
    dialog.wait_for(state='hidden',timeout=8000)

def wipe(page):
    page.evaluate("""()=>{for(const e of [...m.enemies.getChildren()])while(e.active && e.health>0)m.damageEnemy(e)}""")

def save_frames(page,group,tag):
    for i,img in enumerate(page.evaluate('captures.'+group)):
        (args.out/(tag+'-'+group+'-'+str(i)+'.png')).write_bytes(base64.b64decode(img.split(',')[1]))

def encounter(pw,origin,previous):
    tag='before' if previous else 'after'
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    errors=[];generate=[]
    def route(r):
        u=r.request.url
        if '/api/generate' in u:generate.append(u)
        if u.startswith((origin+'/','data:','blob:')) and '/api/' not in u:r.continue_()
        else:r.abort()
    ctx.route('**/*',route);page=ctx.new_page()
    page.set_default_timeout(12000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(origin+'/create#config='+share)
    boot(page,1)
    if not previous:
        initial=page.evaluate("m.remainingQuestEnemies")
        ninja_edit(page)
        page.wait_for_function("m.enemies.getChildren().every(e=>e.texture.key==='edit-ninja-side')")
        assert initial==page.evaluate("m.remainingQuestEnemies")
        page.reload();boot(page,1)
        page.wait_for_function("m.enemies.getChildren().every(e=>e.texture.key==='edit-ninja-side')")
        print('Live and reloaded ninja enemies passed',flush=True)
    wipe(page)
    if not previous:
        ninja_edit(page)
        page.get_by_text('Ninjas appear in the next level.',exact=False).wait_for()
        assert page.evaluate("m.remainingQuestEnemies===0 && m.exitMarker.active")
    page.evaluate("m.reachExit()");boot(page,2)
    if not previous:
        assert page.evaluate("m.enemies.getChildren().every(e=>e.texture.key==='edit-ninja-side')")
    wipe(page);page.evaluate("m.reachExit()");boot(page,3)
    wipe(page);page.evaluate("m.reachExit()")
    page.wait_for_function("!!m.contextBoss && m.boss.active")
    page.evaluate("""()=>{window.b=m.boss;window.c=m.contextBoss;window.captures={walk:[],prepare:[],attack:[]};
      window.frames={walk:[],prepare:[],attack:[]};window.strides=[];
      const p=s.player, lane=m.bossLane;
      // Use a clear section of the real walkable boss lane. Movement and fire
      // run entirely through the production AI and Phaser physics.
      const x=Math.max(lane.left+75,Math.min(lane.right-425,b.x-120));
      b.body.reset(x,lane.y-(b.body.bottom-b.y));b.body.updateFromGameObject();
      window.placeHero=(gap)=>{p.setFlipX(true);p.body.reset(b.x+gap,lane.y-(p.body.bottom-p.y));p.body.updateFromGameObject();};
      placeHero(400);
      s.cameras.main.startFollow(b,false,1,1);
      const canvas=s.game.canvas;
      let nextWalk=0;
      const snap=()=>{if(!b.active)return;
        const group=c.phase==='move'?'walk':c.phase;
        if(!['walk','prepare','attack'].includes(group))return;
        if(group==='walk' && (Math.abs(b.body.velocity.x)<10 || nextWalk>b.x))return;
        if(group==='walk' && captures.walk.length>=8 || group!=='walk' && captures[group].length>=6)return;
        const name=String(b.frame.name);
        if(group!=='walk' && frames[group].includes(name))return;
        const cam=s.cameras.main,scale=canvas.width/s.scale.width;
        const cx=(b.x-cam.worldView.x)*cam.zoom,cy=(b.y-cam.worldView.y)*cam.zoom;
        const w=Math.min(260,cam.width),h=156;
        if(cx-w/2<0 || cy-h/2<0 || cx+w/2>cam.width || cy+h/2>cam.height)return;
        const shot=document.createElement('canvas');shot.width=w;shot.height=h;
        shot.getContext('2d').drawImage(canvas,(cx-w/2)*scale,(cy-h/2)*scale,w*scale,h*scale,0,0,w,h);
        captures[group].push(shot.toDataURL());frames[group].push(name);
        if(group==='walk'){nextWalk=b.x+4;strides.push(b.x);}
      };s.game.events.on('postrender',snap);
    }""")
    print(tag,page.evaluate("({lane:m.bossLane,bx:b.x,px:s.player.x,texture:b.texture.key})"),flush=True)
    try:page.wait_for_function("captures.walk.length===8",timeout=6000)
    except Exception:
        print(page.evaluate("({frames,strides,x:b.x,px:s.player.x,y:b.y,phase:c.phase,cam:s.cameras.main.worldView,vel:b.body.velocity.x})"),flush=True);raise
    page.evaluate("()=>{placeHero(165);}")
    page.wait_for_function("captures.attack.length>=1",timeout=9000)
    if not previous:
        page.wait_for_function("c.shots.getChildren().some(p=>p.active) || c.cycle>0")
        assert page.evaluate("new Set(frames.walk).size>=4 && frames.prepare.length>=3 && b.texture.key==='cinderwing-volcanic'")
        # Let the normal player's projectile land on the moving, animated boss.
        page.get_by_role('button',name='Shoot',exact=True).tap()
        page.wait_for_function("b.health<c.tuning.health")
    assert not errors and not generate,(errors,generate)
    for group in ('walk','prepare','attack'):save_frames(page,group,tag)
    print(tag,page.evaluate("({walk:frames.walk,windup:frames.prepare,release:frames.attack,hp:b.health})"),flush=True)
    ctx.close();browser.close()

with sync_playwright() as pw:
    if args.baseline:encounter(pw,args.baseline.rstrip('/'),True)
    encounter(pw,args.url.rstrip('/'),False)
