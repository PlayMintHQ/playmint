"""Capture live guest encounters against the same seeded map on two builds."""
import argparse
import base64
import json
import re
import uuid
from pathlib import Path
from playwright.sync_api import sync_playwright

CASES = {
    'champion': ('platformer','forest','Forest, final boss: the Iron Warden','champion-forest'),
    'sorcerer': ('platformer','forest','Forest with spiders','sorcerer-forest'),
    'guardian': ('platformer','ice','Glacier','guardian-ice'),
    'dragon': ('platformer','lava','Volcanic world','cinderwing-volcanic'),
    'robot': ('shooter','space','Space world with aliens','robot-space'),
    'district': ('shooter','rooftop','Cyberpunk rooftop with drones','district-city'),
    'arena': ('shooter','sahel','African city with monsters','arena-sahel'),
}
ROOT = Path(__file__).resolve().parents[1]
def config_for(key, before):
    mode,theme,prompt,_ = CASES[key]
    template = 'volcanic-ninjas' if mode=='platformer' else 'arena-loot'
    html = (ROOT/f'public/examples/{template}.html').read_text()
    cfg=json.loads(base64.b64decode(re.search('#config=([^"]+)',html)[1]))
    cfg.pop('quickStartWorld',None)
    cfg.update(gameId=str(uuid.uuid5(uuid.NAMESPACE_URL,'playmint/boss-cast/'+key)),gameName=prompt,
               sourcePrompt=prompt,themeKey=theme,visualProfile='advanced',advancedLibraryRevision=2,
               progression={'levels':1},shooterEnemiesPerWave=1,shooterWaveCount=1,layoutSeed='boss-cast',playerHearts=8)
    if before and key=='champion':
        # The previous brief could not parse the boss clause. Restore the exact
        # prompt on the same loaded forest and restart its real encounter planner.
        cfg['sourcePrompt']='Forest'
    return cfg

BOOT="""() => {
  const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
  if(!sc?.player?.body || !sc.gameConfig.assetMeta?.advancedWorld || !sc.gameModeManager.activeMode?.enemies?.countActive(true) || window.__GAME_IS_TRANSITIONING)return false;
  window.s=sc;window.m=sc.gameModeManager.activeMode;return true;
}"""

POSITION="""() => {
  window.side=s.gameConfig.gameType==='platformer';
  window.b=side?m.boss:m.boss.fighter;
  window.context=side?m.contextBoss:m.boss.context;
  const lane=m.bossLane;
  if(side){
    const x=Math.max(lane.left+90,Math.min(lane.right-435,b.x-120));
    b.body.reset(x,lane.y-(b.body.bottom-b.y));b.body.updateFromGameObject();
    window.placeHero=(gap)=>{const p=s.player;p.body.reset(b.x+gap,lane.y-(p.body.bottom-p.y));p.body.updateFromGameObject()};
    placeHero(400);
  }else{
    // One contiguous stretch of the real arena floor, clear of cover.
    const clear=(x,y)=>(m.walkRects||[]).every(r=>r.x+r.width<x-52 || r.x>x+400 || r.y+r.height<y-64 || r.y>y+64);
    let point;
    for(let y=m.worldHeight*.35;!point&&y<m.worldHeight*.75;y+=42)
      for(let x=m.worldWidth*.24;x<m.worldWidth*.65;x+=42)
        if(clear(x,y)){point={x,y};break}
    if(!point)throw Error('Missing open lane in arena');
    b.body.reset(point.x,point.y);b.body.updateFromGameObject();
    window.placeHero=(gap)=>{s.player.body.reset(b.x+gap,b.y);s.player.body.updateFromGameObject()};
    placeHero(360);
    if(!context){
      const fire=m.boss.fire.bind(m.boss);
      m.boss.fire=(time)=>{fire(time);window.lastFire=time;};
    }
  }
  s.cameras.main.startFollow(b,false,1,1);
  window.samples={move:[],prepare:[],attack:[],recover:[]};
  window.names={move:[],prepare:[],attack:[],recover:[]};
  window.phaseAt={};
  const canvas=s.game.canvas;
  const take=()=>{
    if(!b.active)return;
    const t=s.time.now;
    const phase=context?.phase || (side?({approach:'move',windup:'prepare',charge:'attack',recover:'recover'})[m.bossPhase]:
      (m.boss.releaseAt?'prepare':t-window.lastFire<200?'attack':t-window.lastFire<540?'recover':'move'));
    if(!samples[phase] || samples[phase].length>=8 || (phase==='move' && b.body.speed<7))return;
    if(window.uniquePoses && names[phase].includes(String(b.frame.name)))return;
    if(!window.uniquePoses && phaseAt[phase]>t)return;
    const cam=s.cameras.main,scale=canvas.width/s.scale.width,w=180,h=144;
    const cx=(b.x-cam.worldView.x)*cam.zoom,cy=(b.y-cam.worldView.y)*cam.zoom;
    if(cx-w/2<0 || cy-h/2<0 || cx+w/2>cam.width || cy+h/2>cam.height)return;
    const pic=document.createElement('canvas');pic.width=w;pic.height=h;
    pic.getContext('2d').drawImage(canvas,(cx-w/2)*scale,(cy-h/2)*scale,w*scale,h*scale,0,0,w,h);
    samples[phase].push(pic.toDataURL()); names[phase].push(String(b.frame.name));
    phaseAt[phase]=t+(phase==='attack'?35:phase==='prepare'?85:60);
  };
  s.game.events.on('postrender',take);
}"""

def run(browser, url, key, out, before):
    cfg=config_for(key,before)
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    errors, paid = [], []
    def route(request):
        address=request.request.url
        if '/api/generate' in address:paid.append(address)
        if address.startswith((url+'/','data:','blob:')) and '/api/' not in address:request.continue_()
        else:request.abort()
    ctx.route('**/*',route)
    page=ctx.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    try:
        share=base64.b64encode(json.dumps(cfg,separators=(',',':')).encode()).decode()
        page.goto(url+'/create#config='+share)
        page.wait_for_function(BOOT,timeout=30000)
        if key=='champion' and before:
            page.evaluate("prompt=>s.scene.restart({...s.gameConfig,sourcePrompt:prompt})",CASES[key][2])
            page.wait_for_function("window.s?.contextualBoss?.verified?.id==='champion'")
            page.wait_for_function(BOOT)
        page.evaluate("""() => {
          s.combatHealth.invulnerableUntil=s.time.now+500000;
          for(const e of [...m.enemies.getChildren()])while(e.active && e.health>0)m.damageEnemy(e);
          if(s.gameConfig.gameType==='platformer')m.reachExit();
        }""")
        page.wait_for_function("m.boss?.active || m.boss?.fighter?.active",timeout=30000)
        page.evaluate('flag=>window.uniquePoses=flag',not before)
        page.evaluate(POSITION)
        page.wait_for_function("samples.move.length>=4",timeout=20000)
        page.evaluate("placeHero(side?(context?.profile.verified.id==='champion'?145:context?170:105):200)")
        page.wait_for_function("samples.attack.length && samples.recover.length",timeout=25000)
        stats=page.evaluate("""()=>({texture:b.texture.key,frames:names,hp:b.health,name:s.bossVitals.name,
          world:s.gameConfig.assetMeta.advancedWorld.brief.environment,source:s.gameConfig.sourcePrompt,
          body:[b.body.width,b.body.height],projectiles:(context?.shots||m.boss.projectiles)?.getLength()||0})""")
        if not before:
            assert stats['texture']==CASES[key][3],stats
            for phase in ('move','prepare','attack'):
                assert len(set(stats['frames'][phase]))>=2,(key,phase,stats)
        assert stats['source']==CASES[key][2] and stats['world']==CASES[key][1],stats
        if key in ['dragon','robot','district','arena']:assert stats['projectiles']>0,stats
        folder=out/('before' if before else 'after')/key
        folder.mkdir(parents=True,exist_ok=True)
        for group,frames in page.evaluate('samples').items():
            for n,frame in enumerate(frames):
                (folder/f'{group}-{n}.png').write_bytes(base64.b64decode(frame.split(',')[1]))
        page.evaluate("()=>{while(b.active && b.health>0)m.damageEnemy(b)}")
        page.wait_for_function('s.isGameOver && s.hasWon')
        assert not errors and not paid,(errors,paid)
        print(key,stats,flush=True)
        (folder/'result.json').write_text(json.dumps(stats))
    except Exception:
        print(key, 'diagnostic',page.evaluate("""()=>({text:document.body.innerText.slice(-440),profile:window.s?.contextualBoss?.verified,phase:window.context?.phase,
          name:window.s?.bossVitals?.name,frames:window.names, texture:window.b?.texture?.key})"""),errors,flush=True)
        raise
    finally:
        ctx.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--url',required=True)
    parser.add_argument('--before',action='store_true')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('cases',nargs='*')
    args=parser.parse_args()
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
            for name in args.cases or CASES:run(browser,args.url.rstrip('/'),name,args.out,args.before)
