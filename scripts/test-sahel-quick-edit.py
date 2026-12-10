"""Reproduce the two reported guest edits in the same live Phaser encounter."""
import argparse, base64, json, re, time
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--before',action='store_true')
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
origin=args.url.rstrip('/')
key=re.search('#config=([^"]+)',(Path(__file__).resolve().parents[1]/'public/examples/sahel-cast.html').read_text())[1]
original=json.loads(base64.b64decode(key))
original.pop('quickPlayer',None)
original.pop('quickEnemy',None)
key=base64.b64encode(json.dumps(original,separators=(',',':')).encode()).decode()
boot="""()=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
 if(!sc?.player?.body || sc.gameConfig.assetMeta?.advancedWorld?.brief.environment!=='sahel' || window.__GAME_IS_TRANSITIONING)return false;
 window.s=sc;window.m=sc.gameModeManager.activeMode;return !!m?.enemies.countActive(true)}"""
with sync_playwright() as pw:
    with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        errors,external=[],[]
        def route(r):
            u=r.request.url
            if '/api/' in u:external.append(u)
            if u.startswith((origin+'/','data:','blob:')) and '/api/' not in u:r.continue_()
            else:r.abort()
        ctx.route('**/*',route);page=ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(origin+'/create#config='+key);page.wait_for_function(boot)
        page.evaluate("""()=>{
          const enemies=m.enemies.getChildren().filter(e=>e.active);
          for(const e of enemies.slice(2))while(e.active && e.health>0)m.damageEnemy(e);
          s.damagePlayer();s.combatHealth.invulnerableUntil=s.time.now+500000;
          window.foe=enemies[0];window.hero=s.player;window.firstScene=s;
          window.geometry=()=>[hero.body.width,hero.body.height,hero.body.isCircle];
          window.state=()=>[s.score,s.combatHealth.hearts,s.progress.stage,m.remainingQuestEnemies,s.gameConfig.sourcePrompt,
                            s.gameConfig.gameType,s.gameConfig.assetMeta.advancedWorld.brief.environment];
          window.previous=state();window.oldSize=geometry();
          window.swaps=[];
          const pose=a=>[a.x,a.y,a.body.x,a.body.y,a.body.width,a.body.height,a.body.velocity.x,a.body.velocity.y];
          for(const [role,actor] of [['hero',hero],['enemy',foe]]){
            const setTexture=actor.setTexture;
            actor.setTexture=function(key,...args){
              if(key.startsWith('edit-') && key!==this.texture.key){
                const before=pose(this);
                queueMicrotask(()=>swaps.push({role,before,after:pose(this)}));
              }
              return setTexture.call(this,key,...args);
            };
          }

        }""")
        dialog=page.get_by_role('dialog',name='Quick edit')
        def edit(command,accepted=True):
            page.get_by_role('button',name='Quick Edit',exact=True).tap()
            dialog.get_by_role('textbox').fill(command)
            started=time.monotonic()
            dialog.get_by_role('button',name='Apply',exact=True).tap()
            if accepted:dialog.wait_for(state='hidden')
            else:dialog.get_by_role('alert').wait_for()
            print(command,round((time.monotonic()-started)*1000),'ms',flush=True)

        edit('Replace the enemies with robots')
        page.wait_for_function("s.gameConfig.quickEnemy==='robot' && foe.texture.key.startsWith('edit-robot')")
        edit('I want a Knight as hero',not args.before)
        if args.before:
            assert 'could not be applied' in dialog.get_by_role('alert').inner_text()
            dialog.get_by_role('button',name='Cancel').tap()
        else:
            page.wait_for_function("hero.texture.key==='edit-knight-side'")
            assert page.evaluate("s===firstScene && s.player===hero && JSON.stringify(state())===JSON.stringify(previous)"), page.evaluate("({now:state(),previous,same:s===firstScene,samePlayer:s.player===hero})")
            assert page.evaluate("swaps.length===2 && swaps.every(e=>e.before.every((n,i)=>Math.abs(n-e.after[i])<0.01))"),page.evaluate("swaps")
            assert page.evaluate("geometry().every((n,i)=>Math.abs(n-oldSize[i])<0.01)")
            assert page.evaluate("foe.texture.key==='edit-robot-sahel-side' && s.gameConfig.quickPlayer==='knight'")

        # Frame the ordinary actors in a safe stretch of the real market.
        # Both builds use the same positions, art layers, level and controls.
        page.evaluate("""()=>{
          const lane=foe.patrolPlatform.body, x=lane.center.x;
          foe.body.reset(x+12,lane.top-(foe.body.bottom-foe.y));foe.body.updateFromGameObject();
          hero.body.reset(x-42,lane.top-(hero.body.bottom-hero.y));hero.body.updateFromGameObject();
          s.cameras.main.startFollow(hero,false,1,1);
          window.shots=[];let last=0;
          const canvas=s.game.canvas;
          const grab=()=>{
            if(shots.length>=8 || s.time.now-last<85)return;
            const cam=s.cameras.main,scale=canvas.width/s.scale.width,w=232,h=145;
            const cx=((foe.x+hero.x)/2-cam.worldView.x)*cam.zoom,cy=(foe.body.bottom-29-cam.worldView.y)*cam.zoom;
            const pic=document.createElement('canvas');pic.width=w;pic.height=h;
            pic.getContext('2d').drawImage(canvas,(cx-w/2)*scale,(cy-h/2)*scale,w*scale,h*scale,0,0,w,h);
            shots.push(pic.toDataURL());last=s.time.now;
          };
          s.game.events.on('postrender',grab);
        }""")
        page.wait_for_function('shots.length===8')
        for n,img in enumerate(page.evaluate('shots')):
            (args.out/f'pose-{n}.png').write_bytes(base64.b64decode(img.split(',')[1]))
        print('before' if args.before else 'after',page.evaluate('({state:previous,hero:hero.texture.key,foe:foe.texture.key,body:geometry()})'),flush=True)
        if not args.before:
            page.reload();page.wait_for_function(boot)
            page.wait_for_function("s.player.texture.key==='edit-knight-side' && m.enemies.getChildren().every(e=>e.texture.key==='edit-robot-sahel-side')")
            assert page.get_by_role('button',name='Shoot',exact=True).is_visible()
            page.get_by_role('button',name='Shoot',exact=True).tap()
            page.wait_for_function("m.projectiles.getLength()>0")
            page.get_by_role('button',name='Melee Attack',exact=True).tap()
            page.wait_for_function("s.player._pmMotionEvent?.action==='attack'")
            # Open the delivered example in a fresh guest before any edits.
            empty=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
            empty.route('**/*',route)
            fresh=empty.new_page()
            fresh.on('pageerror',lambda e: errors.append(str(e)))
            fresh.goto(origin+'/examples/sahel-cast.html')
            fresh.wait_for_function(boot)
            assert fresh.evaluate("s.player.texture.key==='edit-knight-side' && m.enemies.getChildren().every(e=>e.texture.key==='edit-robot-sahel-side')")
            empty.close()
            print('Position, velocity, collision boxes and encounter retained. Guest reload, touch shot, melee and direct guest example passed.',flush=True)
        assert not errors and not external,(errors,external)
