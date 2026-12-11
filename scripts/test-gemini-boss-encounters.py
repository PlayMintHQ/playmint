"""Mobile encounters through the creator. Accelerate ordinary waves, then observe the boss in real time."""
import argparse
import json
import subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--reviewed-quest',help='Exact prompt in an existing, qualified local snapshot.')
parser.add_argument('--captures',type=Path)
opts=parser.parse_args()
origin=opts.url.rstrip('/')
assert urlparse(origin).hostname in ['localhost','127.0.0.1']
if opts.captures:opts.captures.mkdir(parents=True,exist_ok=True)
cases=[('Action Quest','Illustrated','A coral observatory guarded by tidal creatures'),('Shooter Arena','Pixel Art','Mechanical wasps patrol an orbital garden')]
if opts.reviewed_quest:cases=[('Action Quest','Cinematic',opts.reviewed_quest)]
with subprocess.Popen(['node','scripts/art-provider-double.mjs','--stdio','--gemini'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as server,sync_playwright() as pw:
 with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-webgl']) as browser:
  for mode,style,prompt in cases:
   ctx=browser.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True,service_workers='block')
   errors=[];legacy=[];actions=[]
   def route(r):
    url=r.request.url
    if any(t in url for t in ['/assets/themes/','/assets/bosses/','/assets/atlas/','/assets/advanced/']):
     legacy.append(url);r.abort();return
    if url==origin+'/api/art' and not opts.reviewed_quest:
     body=r.request.post_data_json;actions.append(body['action'])
     server.stdin.write(json.dumps(body)+'\n');server.stdin.flush()
     ans=json.loads(server.stdout.readline());r.fulfill(status=ans['status'],json=ans['response']);return
    if (url.startswith(origin+'/') and '/api/' not in url) or url.startswith(('data:','blob:')):r.continue_()
    else:r.abort()
   ctx.route('**/*',route);p=ctx.new_page();p.on('pageerror',lambda e: errors.append(str(e)))
   try:
    if opts.reviewed_quest:
     from urllib.parse import urlencode
     p.goto(origin+'/create?'+urlencode(dict(replay='qualified',mode='platformer',style='cinematic',prompt=prompt)))
    else:
     p.goto(origin+'/create')
     p.locator('.mode-bubble.playable').filter(has_text=mode).click()
     p.locator('.pm-visual-profile').filter(has_text=style).click()
     p.get_by_role('textbox',name='Describe your game').fill(prompt)
    p.get_by_role('button',name='Quick Start' if opts.reviewed_quest else 'Generate',exact=True).click()
    p.wait_for_function("""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(!s?.gameModeManager?.activeMode?.enemies || !s.player?.body || !s.contextualBoss?.generated || window.__GAME_IS_TRANSITIONING)return false;
      window.s=s;return true}""",timeout=60000)
    # Use the normal completion handlers in each level. No direct boss spawns or forced boss phases.
    p.evaluate("""()=>{window.encounterPrep=setInterval(()=>{
      const m=s.gameModeManager.activeMode;
      if(s.stageComplete || s.isGamePaused || !m?.enemies)return;
      if(m.boss){clearInterval(encounterPrep);return}
      for(const e of [...m.enemies.getChildren()])while(e.active && !e._dying && e.health>0)m.damageEnemy(e);
      if(s.gameConfig.gameType==='platformer' && m.exitPlatform && !m.enemies.getChildren().some(e=>e.active&&!e._dying)){
        const floor=m.exitPlatform.body,p=s.player;
        p.body.reset(m.winZone.x,floor.top-(p.body.bottom-p.y)-1);p.body.updateFromGameObject();
        m.reachExit();
      }
     },120)}""")
    p.wait_for_function("s.gameModeManager.activeMode?.boss?.active || s.gameModeManager.activeMode?.boss?.fighter?.active",timeout=55000)
    p.evaluate("""()=>{window.m=s.gameModeManager.activeMode;window.b=m.boss.fighter||m.boss;window.c=m.contextBoss||m.boss.context;
     window.trace=[];s.events.on('postupdate',()=>{if(!b.active||trace.length>4000)return;
      trace.push({phase:c.phase,frame:b.frame.name,x:b.x,y:b.y,px:s.player.x,py:s.player.y,health:s.combatHealth.hearts,shots:c.shots.countActive(true)})})}""")
    p.wait_for_function("trace.some(o=>o.phase==='move')",timeout=10000)
    p.wait_for_function("trace.some(o=>o.phase==='prepare')",timeout=15000)
    if opts.captures:p.screenshot(path=str(opts.captures/'prepare.png'))
    p.wait_for_function("trace.some(o=>o.phase==='attack') && trace.some(o=>o.phase==='recover')",timeout=12000)
    # Capture the dramatic phase on the next cycle, independently of browser screenshot latency.
    if opts.captures:
     p.evaluate("""()=>{s.events.on('postupdate',()=>{if(!window.frozen && c.phase==='attack' && b.frame.name===b.scene.gameConfig.assetMeta.slots.boss.frames.clips.attack.at(-1)){
       window.frozen=true;s.scene.pause();
     }})}""")
     p.wait_for_function('window.frozen',timeout=15000)
     p.screenshot(path=str(opts.captures/'attack.png'))
     p.evaluate("s.scene.resume()")
    summary=p.evaluate("""()=>({name:s.bossVitals.name,texture:b.texture.key,action:s.gameConfig.assetMeta.slots.boss.encounter?.action,level:s.progress.stage,levels:s.progress.levels,
     distanceClosed:Math.max(...trace.map(o=>Math.hypot(o.x-o.px,o.y-o.py)))-Math.min(...trace.map(o=>Math.hypot(o.x-o.px,o.y-o.py))),
     travelled:Math.max(...trace.map(o=>Math.hypot(o.x-trace[0].x,o.y-trace[0].y))),
     phases:Object.fromEntries(['move','prepare','attack','recover'].map(ph=>[ph,[...new Set(trace.filter(o=>o.phase===ph).map(o=>o.frame))]])),
     hits:Math.max(...trace.map(o=>o.health))-Math.min(...trace.map(o=>o.health)), shots:Math.max(...trace.map(o=>o.shots))})""")
    assert summary['texture']=='dyn_boss' and summary['level']==summary['levels'],summary
    assert summary['distanceClosed']>5 and summary['travelled']>5 and len(summary['phases']['prepare'])>=2 and len(summary['phases']['attack'])>=2,summary
    if summary['action']=='projectile':
     assert summary['shots']>0,summary
    else:
     assert summary['hits']>0,summary
    p.evaluate('()=>{while(b.active && !b._dying && b.health>0)m.damageEnemy(b)}')
    p.wait_for_function('s.isGameOver',timeout=12000)
    assert p.evaluate('s.hasWon'), 'The player lost before the boss was defeated.'
    assert not errors and not legacy,(errors,legacy)
    print(mode,style,json.dumps(summary),flush=True)
   except Exception:
    print('Failure',mode,errors,p.locator('body').inner_text()[:400],p.evaluate("""()=>({profile:window.s?.contextualBoss?.verified,phase:window.c?.phase,
     stage:window.s?.progress?.stage,last:window.trace?.at(-1),first:window.trace?.[0],lane:window.m?.bossLane,phases:[...new Set((window.trace||[]).map(o=>o.phase))]})"""),flush=True)
    raise
   finally:ctx.close()
