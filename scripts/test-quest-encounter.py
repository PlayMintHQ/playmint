"""Verify an actual Advanced Quest encounter. Both trials use the shipped level and Arcade physics."""
import argparse
import base64
import io
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',type=Path,required=True)
args=parser.parse_args()
origin=args.url.rstrip('/')
assert urlparse(origin).hostname in ('127.0.0.1','localhost')
args.out.mkdir(parents=True,exist_ok=True)

setup="""()=>{
 const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),m=s.gameModeManager.activeMode;
 const e=m.enemies.getChildren()[0],p=s.player,b=e.patrolPlatform;
 const floor=s.floor.body.top;
 // Place only the hero: the opponent, ledge, artwork, camera and hit rules are the normal ones.
 p.body.reset(b.x,p.y); p.body.updateFromGameObject();
 s.cameras.main.centerOn(p.x,p.y);
 window.trial={s,m,e,p,floor,spawn:e.y,ledge:b.body.top,walk:new Set(),poses:new Set(),frames:[],shots:0,
              lastHealth:s.combatHealth.hearts,landed:false,attacks:new Set(),hits:[]};
 const t=trial;
 let last=0;
 const buffer=document.createElement('canvas');
 buffer.width=350;buffer.height=190;
 const ctx=buffer.getContext('2d');ctx.imageSmoothingEnabled=false;
 const capture=()=>{
   const camera=s.cameras.main,canvas=s.game.canvas;
   const scale=canvas.width/s.scale.width;
   const center=(p.x+e.x)/2;
   const cropX=Math.min(canvas.width-350*scale,Math.max(0,((center-camera.worldView.x)*camera.zoom-175)*scale));
   const cropY=Math.min(canvas.height-190*scale,Math.max(0,((floor-camera.worldView.y)*camera.zoom-153)*scale));
   ctx.drawImage(canvas,cropX,cropY,350*scale,190*scale,0,0,350,190);
   t.frames.push(buffer.toDataURL('image/webp',.88).split(',')[1]);
 };
 s.game.events.on('postrender',()=>{
   if(!e.active || s.isGameOver || window.trial!==t)return;
   const state=e.encounter;
   if(e._pmMotionState?.action==='walk')t.walk.add(e.frame.name);
   if(state?.phase==='prepare' || state?.phase==='strike')t.poses.add(e.frame.name);
   if(state?.phase==='strike')t.attacks.add(state.attack);
   if(e.body.blocked.down && Math.abs(e.body.bottom-floor)<4)t.landed=true;
   const shots=m.questCombat.shots.countActive(true);
   t.shots=Math.max(t.shots,shots);
   if(t.lastHealth>s.combatHealth.hearts)t.hits.push(state?.attack);
   t.lastHealth=s.combatHealth.hearts;
   if(s.time.now-last>85 && t.frames.length<100){
     capture();last=s.time.now;
   }
 });
}"""

def start(page):
    page.goto(origin+'/comparisons/gemini-preview/play.html')
    page.get_by_role('button',name='Jouer',exact=True).click()
    page.wait_for_function("""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      return s?.player?.body.blocked.down && s.gameModeManager.activeMode?.questCombat && !s.cameras.main.fadeEffect.isRunning}""")
    page.evaluate(setup)

def frames(page):
    data=page.evaluate('trial.frames')
    return [Image.open(io.BytesIO(base64.b64decode(s))).convert('RGB') for s in data]

with sync_playwright() as pw,pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
    page=browser.new_page(viewport={'width':390,'height':800},is_mobile=True,has_touch=True)
    errors=[]; providers=[]
    def intercept(route):
        u=urlparse(route.request.url)
        if u.path.startswith(('/api/art','/__local-art-brief')):providers.append(u.path)
        if route.request.url.startswith(origin+'/') and not u.path.startswith(('/api/','/__local-art-brief')) or u.scheme in ('data','blob'):route.continue_()
        else:route.abort()
    page.route('**/*',intercept)
    page.on('pageerror',lambda e:errors.append(str(e)))
    start(page)
    page.wait_for_function('trial.landed',timeout=20000)
    # The hero stays under the ledge. The same enemy must return to reach them.
    page.wait_for_function('trial.hits.includes("melee")',timeout=20000)
    state=page.evaluate('({walk:trial.walk.size,poses:trial.poses.size,hearts:trial.s.combatHealth.hearts,hits:trial.hits})')
    assert state['walk']>=3 and state['poses']>=3 and state['hearts']<3 and 'melee' in state['hits'],state
    sequence=frames(page)
    print('Walk off ledge, land, telegraph and bite:',state,flush=True)
    start(page)
    page.wait_for_function('trial.landed')
    page.evaluate("""()=>{const {p,e}=trial;p.body.reset(e.x+158*Math.sign(e.x-e.patrolPlatform.x),p.y);p.body.updateFromGameObject();trial.frames.length=0}""")
    page.wait_for_function('trial.shots>0 && trial.hits.length && trial.attacks.has("ranged")',timeout=20000)
    print('Targeted projectile reached hero:',page.evaluate('trial.hits'),flush=True)
    sequence.extend(frames(page))
    sequence[0].save(args.out/'combat.webp',save_all=True,append_images=sequence[1:],duration=105,loop=0,quality=83)
    # Disable damage using the live config path, including any previously released projectile.
    page.evaluate("""()=>{window.dispatchEvent(new CustomEvent('update-game-config',{detail:{...trial.s.gameConfig,enemyAttacks:false}}));
                         trial.checkAt=trial.s.time.now;trial.checkHealth=trial.s.combatHealth.hearts}""")
    page.wait_for_function('trial.s.time.now>trial.checkAt+2200')
    assert page.evaluate('!trial.m.questCombat.shots.countActive(true) && trial.s.combatHealth.hearts===trial.checkHealth')
    # Put the hero on the shelf once the spider reaches the floor. Check line of sight
    # at each real release and require a successful throw from the flank.
    start(page)
    page.wait_for_function('trial.landed')
    page.evaluate("""()=>{const {m,e,p}=trial, ledge=e.patrolPlatform;
      p.body.reset(ledge.x,ledge.body.top-9);p.body.updateFromGameObject();
      trial.hits=[];trial.blockedReleases=0;
      const launch=m.questCombat.throw.bind(m.questCombat);
      m.questCombat.throw=(actor,state)=>{
        const count=m.questCombat.shots.countActive(true);
        launch(actor,state);
        if(m.questCombat.shots.countActive(true)>count && !m.questCombat.clearLine(actor.body.center,state.aim))trial.blockedReleases++;
      };
    }""")
    page.wait_for_function('trial.hits.includes("ranged")',timeout=20000)
    assert page.evaluate('trial.blockedReleases===0')
    print('Opponent finds a clear throwing angle to the raised hero.',flush=True)
    page.goto(origin+'/?profile=advanced')
    mode=page.locator('.mode-bubble.playable').filter(has_text='Action Quest')
    if mode.get_attribute('aria-pressed')!='true':mode.tap()
    page.get_by_role('textbox',name='Describe your game').fill('Amethyst forest with spiders')
    page.get_by_role('button',name='Generate',exact=True).tap()
    page.wait_for_function("""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(!s?.gameModeManager?.activeMode?.exitMarker || !s.player.body.blocked.down)return false;
      window.original=s;window.originalZone=s.gameModeManager.activeMode.winZone;return true}""")
    for command,texture in [('Remplace la porte de sortie par un sas spatial','airlock'),
                            ("Change the exit door to an amethyst arch",'amethyst-exit')]:
        page.get_by_role('button',name='Quick Edit',exact=True).tap()
        dialog=page.get_by_role('dialog',name='Quick edit')
        dialog.get_by_role('textbox').fill(command)
        dialog.get_by_role('button',name='Apply',exact=True).tap()
        dialog.wait_for(state='hidden',timeout=15000)
        page.wait_for_function("""id=>{const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),m=s.gameModeManager.activeMode;
          return original===s && m.winZone===originalZone && m.exitMarker.list[0].texture.key==='exit-design-'+id}""",arg=texture)
    assert not errors and not providers,(errors,providers)
    print('Live EN/FR exit edits preserve scene and win trigger. Provider requests:',len(providers),flush=True)
