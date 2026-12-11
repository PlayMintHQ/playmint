"""Measure painted Phaser pickups and collect them through real Arcade overlaps."""
import argparse
import base64
import io
import json
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--before',help='Optional previous build of the same amethyst level')
parser.add_argument('--out',required=True,type=Path)
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
metrics={}
shots={}

def launch(page,origin,mode):
    if mode=='platformer':
        page.goto(origin+'/comparisons/gemini-preview/play.html')
        page.get_by_role('button',name='Jouer',exact=True).tap()
    else:
        page.goto(origin+'/?profile=advanced')
        btn=page.locator('.mode-bubble.playable').filter(has_text={'runner':'Runner','shooter':'Shooter Arena'}[mode])
        if btn.get_attribute('aria-pressed')!='true':btn.tap()
        page.get_by_role('textbox',name='Describe your game').fill('Space world aliens')
        page.get_by_role('button',name='Generate',exact=True).tap()
    page.wait_for_function("""mode=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(!s?.player?.body || s.gameConfig.gameType!==mode || !s.gameModeManager?.activeMode ||
        !s.gameConfig.assetMeta?.advancedWorld || s.cameras.main.fadeEffect.isRunning || window.__GAME_IS_TRANSITIONING)return false;
      window.s=s;window.m=s.gameModeManager.activeMode;return true}""",arg=mode)

measure="""obj=>{
  const f=obj.frame,c=document.createElement('canvas');
  c.width=f.cutWidth;c.height=f.cutHeight;
  const g=c.getContext('2d');g.drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,0,0,c.width,c.height);
  const bytes=g.getImageData(0,0,c.width,c.height).data;
  let left=c.width,right=0,top=c.height,bottom=0;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(bytes[(x+y*c.width)*4+3]>16){
    left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);
  }
  const world=Math.max((right-left)*obj.scaleX,(bottom-top)*obj.scaleY);
  return {world,screen:world*s.cameras.main.zoom*s.game.canvas.getBoundingClientRect().width/s.scale.width};
}"""

def record(page,mode,name,target=None):
    value=page.evaluate('('+measure+')(window.item)')
    metrics.setdefault(mode,{})[name]=value
    if target is not None:assert abs(value['world']-target)<1,(mode,name,value)
    return value

def collect(page):
    page.evaluate("""()=>{const p=s.player,t=item.body.center;
      p.body.reset(p.x+t.x-p.body.center.x,p.y+t.y-p.body.center.y);p.body.updateFromGameObject()}""")
    page.wait_for_function('!item.active',timeout=6500)

def snapshot(page):
    data=page.evaluate("""async()=>{
      const camera=s.cameras.main;camera.stopFollow();camera.centerOn(item.x,item.y);
      return new Promise(resolve=>s.game.events.once('postrender',()=>{
        const canvas=s.game.canvas,scale=canvas.width/s.scale.width;
        const x=(item.x-camera.worldView.x)*camera.zoom,y=(item.y-camera.worldView.y)*camera.zoom;
        const c=document.createElement('canvas');c.width=180;c.height=124;
        c.getContext('2d').drawImage(canvas,(x-90)*scale,(y-55)*scale,180*scale,124*scale,0,0,180,124);
        resolve(c.toDataURL('image/png').split(',')[1]);
      }));
    }""")
    return Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')

with sync_playwright() as pw,pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
    builds=[('after',args.url)]
    if args.before:builds.insert(0,('before',args.before))
    for label,origin in builds:
        origin=origin.rstrip('/')
        assert urlparse(origin).hostname in ['localhost','127.0.0.1']
        ctx=browser.new_context(viewport={'width':390,'height':800},is_mobile=True,has_touch=True,service_workers='block')
        errors=[];providers=[]
        def intercept(r):
            u=urlparse(r.request.url)
            if u.path.startswith(('/api/art','/__local-art-brief','/api/generate')):providers.append(u.path)
            if r.request.url.startswith(origin+'/') and not u.path.startswith(('/api/','/__local-art-brief')) or u.scheme in ('data','blob'):r.continue_()
            else:r.abort()
        ctx.route('**/*',intercept)
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        launch(page,origin,'platformer')
        for reward in ['heart','gem']:
            page.evaluate("r=>{window.item=m.collectibles.getChildren().find(o=>o.rewardType===r)}",reward)
            record(page,label+'-quest',reward,48 if label=='after' else None)
            shots[(label,reward)]=snapshot(page)
        if label=='after':
            page.evaluate("""()=>{s.combatHealth.hearts=s.combatHealth.max-1;
              window.item=m.collectibles.getChildren().find(o=>o.rewardType==='heart')}""")
            collect(page)
            assert page.evaluate('s.combatHealth.hearts===s.combatHealth.max')
            page.evaluate("()=>{window.item=m.collectibles.getChildren().find(o=>o.rewardType==='gem');window.scoreWas=s.score}")
            collect(page)
            assert page.evaluate('s.score>=scoreWas+100')
            launch(page,origin,'runner')
            page.evaluate("""()=>{for(let i=0;i<40 && !m.coins.countActive(true);i++)m.spawnCoinArc(s.player.x+80);
               window.item=m.coins.getFirstAlive();window.scoreWas=s.score;
               item.body.reset(s.player.body.center.x,s.player.body.center.y);item.body.updateFromGameObject();
               window.runnerSize=("""+measure+""")(item);}""")
            page.wait_for_function('!item.active && s.score>scoreWas')
            metrics['runner']=page.evaluate('runnerSize')
            assert abs(metrics['runner']['world']-42)<1,metrics
            launch(page,origin,'shooter')
            page.wait_for_function('m.enemies.getChildren().some(e=>e.active && !e._dying)')
            page.evaluate("""()=>{const enemy=m.enemies.getChildren().find(e=>e.active && !e._dying);
              for(let n=enemy.health;n>0;n--)m.damageEnemy(enemy);
              window.item=s.loot.group.getFirstAlive();window.coin=m.collectibles.getFirstAlive();
              window.separation=Math.hypot(item.x-coin.x,item.y-coin.y);}""")
            record(page,'shooter','drop',80)
            assert page.evaluate('separation>=75')
            typ=page.evaluate('item.lootType')
            collect(page)
            assert page.evaluate('s.loot.state.weapon')==typ
            page.evaluate('()=>{window.item=coin;window.scoreWas=s.score}')
            record(page,'shooter','coin',64)
            collect(page)
            assert page.evaluate('s.score>scoreWas')
        assert not errors and not providers,(errors,providers)
        ctx.close()

if args.before:
    out=Image.new('RGB',(736,560),'#171527')
    d=ImageDraw.Draw(out)
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
    for i,(label,title) in enumerate([('before','Avant'),('after','Après')]):
        x=4+i*368
        d.text((x+10,5),title,font=font,fill='#90ebdd' if i else '#eee5da')
        for j,reward in enumerate(['heart','gem']):
            out.paste(shots[(label,reward)].resize((360,248),Image.Resampling.NEAREST),(x,46+j*256))
    out.save(args.out/'collectibles-avant-apres.jpg',quality=92)
print(json.dumps(metrics,ensure_ascii=False),flush=True)
