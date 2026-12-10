"""Guest touch checks on the two published game configurations. No generation services."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--mode',choices=['arena','quest','runner'])
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
base=args.url.rstrip('/')

def boot(page,mode):
    page.wait_for_function("""mode=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(!sc?.player?.body || sc.gameConfig.gameType!==mode || window.__GAME_IS_TRANSITIONING)return false;
      window.s=sc;window.m=s.gameModeManager.activeMode;return !!m && (mode==='runner'||sc.gameConfig.dynamicAssetUrls);
    }""",arg=mode,timeout=30000)
    page.evaluate("()=>{if(s.combatHealth)s.combatHealth.invulnerableUntil=s.time.now+500000}")

def edit(page,phrase,chip=False,fail=False):
    page.get_by_role('button',name='Quick Edit',exact=True).tap()
    dialog=page.get_by_role('dialog',name='Quick edit')
    if chip:dialog.get_by_role('button',name=phrase,exact=True).tap()
    else:dialog.get_by_role('textbox').fill(phrase)
    dialog.get_by_role('button',name='Apply',exact=True).tap()
    if fail:
        dialog.get_by_text('Available enemies:',exact=False).wait_for()
        dialog.get_by_role('button',name='Cancel').tap()
    else:
        dialog.wait_for(state='hidden',timeout=12000)

def check_combat(page):
    assert page.get_by_role('button',name='Shoot',exact=True).is_visible()
    page.wait_for_function("document.body.innerText.includes('Enemies left:')")
    # Move one genuine enemy into a clear firing lane. Everything after placement
    # uses the physical touch control, projectile/target overlap and damage handlers.
    page.evaluate("""()=>{const p=s.player;
      p.body.reset(360,s.floor.body.top-50);p.body.stop();p.body.setAllowGravity(false);p.setFlipX(false);
      window.foe=m.enemies.getChildren().find(e=>e.active);foe.health=1;
      foe.body.reset(foe.x+p.body.center.x+175-foe.body.center.x,foe.y+p.body.center.y-foe.body.center.y);
      foe.body.setAllowGravity(false);foe.body.moves=false;window.remaining=m.remainingQuestEnemies;
    }""")
    page.get_by_role('button',name='Shoot',exact=True).tap()
    page.wait_for_function("m.projectiles.getChildren().some(p=>p.active&&p.visible&&p.body.velocity.x>0&&!p.body.allowGravity)")
    page.wait_for_function("m.remainingQuestEnemies===remaining-1 && s.loot.state.drops>0")
    page.evaluate("()=>{s.player.setFlipX(true);}")
    page.get_by_role('button',name='Shoot',exact=True).tap()
    page.wait_for_function("m.projectiles.getChildren().some(p=>p.active&&p.body.velocity.x<0&&p.flipX)")
    # Capture actual rendered frames at the three phases of one touch attack.
    page.evaluate("""()=>{const p=s.player;p.setFlipX(false);
      const canvas=s.game.canvas;window.poses={};window.hitFrames=[];
      const capture=()=>{const atk=m.meleeAttacks.getChildren().find(a=>a.active);
        if (!atk)return;
        const frame=Number(atk.frame.name)%6;
        if(![0,2,4].includes(frame)||poses[frame])return;
        const cam=s.cameras.main;
        const cx=(p.body.center.x-cam.worldView.x)*cam.zoom,cy=(p.body.center.y-cam.worldView.y)*cam.zoom;
        const shot=document.createElement('canvas');shot.width=208;shot.height=144;
        const ratio=canvas.width/s.scale.width;
        shot.getContext('2d').drawImage(canvas,(cx-96)*ratio,(cy-77)*ratio,208*ratio,144*ratio,0,0,208,144);
        poses[frame]={image:shot.toDataURL(),hero:p.frame.name,body:atk.body.enable};
      };s.game.events.on('postrender',capture);
      window.endCapture=()=>s.game.events.off('postrender',capture);
      window.foe2=m.enemies.getChildren().find(e=>e.active);foe2.health=3;
      foe2.body.reset(foe2.x+p.body.center.x+65-foe2.body.center.x,foe2.y+p.body.center.y-foe2.body.center.y);
      foe2.body.setAllowGravity(false);foe2.body.moves=false;
    }""")
    page.get_by_role('button',name='Melee Attack',exact=True).tap()
    page.wait_for_function("Object.keys(poses).length===3 && foe2.health===2")
    poses=page.evaluate("()=>{endCapture();return poses}")
    import base64
    for frame,pose in poses.items():
        (args.out/('swing-'+frame+'.png')).write_bytes(base64.b64decode(pose['image'].split(',')[1]))
    assert len({pose['hero'] for pose in poses.values()})>1,poses.keys()
    edit(page,'désactive les projectiles')
    assert page.get_by_role('button',name='Shoot',exact=True).count()==0
    edit(page,'active les projectiles')
    assert page.get_by_role('button',name='Shoot',exact=True).is_visible()
    print('quest: touch shot left/right, damage, loot, objective and three swing poses passed',flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    for slug in [args.mode] if args.mode else ['quest','arena','runner']:
        mode={'arena':'shooter','quest':'platformer','runner':'runner'}[slug]
        ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
        errors=[];generate=[]
        def local(route):
            url=route.request.url
            if '/api/generate' in url:generate.append(url)
            if ((url.startswith(base+'/') and '/api/' not in url) or url.startswith(('data:','blob:'))):route.continue_()
            else:route.abort()
        ctx.route('**/*',local);page=ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        if mode=='runner':
            import base64,json
            payload=base64.b64encode(json.dumps(dict(gameType='runner',gameName='Runner',themeKey='forest',runSpeed=350)).encode()).decode()
            page.goto(base+'/create#config='+payload)
        else:page.goto(base+'/examples/'+slug+'-loot.html')
        boot(page,mode)
        if slug=='quest':check_combat(page)
        if slug=='runner':page.evaluate("s.hitObstacle=()=>{}")
        speed='baseSpeed' if slug=='runner' else 'moveSpeed'
        before=page.evaluate('m.'+speed)
        edit(page,'Make the player faster',True)
        page.wait_for_function('m.'+speed+'>'+str(before))
        edit(page,'Make it night',True)
        page.wait_for_function('s.nightShade?.visible')
        edit(page,'mets le jour')
        page.wait_for_function('!s.nightShade?.visible')
        edit(page,'Replace the enemies with robots',True)
        page.wait_for_function("(m.enemies||m.obstacles).getChildren().some(e=>e.active && e.texture.key.startsWith('edit-'))")
        edit(page,'Remplace les ennemis par des dragons',fail=True)
        edit(page,'Change this into a fire world',True)
        page.wait_for_function("window.__PHASER_GAME?.scene.getScene('GameManagerScene')?.gameConfig.assetMeta?.advancedWorld?.brief.environment==='lava'",timeout=20000)
        boot(page,mode)
        page.reload();boot(page,mode)
        page.wait_for_function("s.gameConfig.assetMeta?.advancedWorld?.brief.environment==='lava' && s.gameConfig.quickEnemy==='robot'")
        if slug=='quest':
            edit(page,'Change this into a forest with spiders')
            page.wait_for_function("window.__PHASER_GAME?.scene.getScene('GameManagerScene')?.gameConfig.assetMeta?.advancedWorld?.brief.enemy==='spider'")
            boot(page,mode)
            assert not page.evaluate("!!s.gameConfig.quickEnemy")
            page.keyboard.press('f')
            page.wait_for_function("m.projectiles.countActive(true)>0")
            edit(page,'désactive les projectiles')
            page.reload();boot(page,mode)
            assert not page.evaluate("m.projectilesEnabled") and page.get_by_role('button',name='Shoot',exact=True).count()==0
            # Advance only the cleanup of the remaining opponents to check the exit prompt.
            page.evaluate("()=>{for(const e of [...m.enemies.getChildren()])while(e.active && e.health>0)m.damageEnemy(e)}")
            page.wait_for_function("document.body.innerText.includes('Exit →') && m.exitMarker?.active")
        assert not errors and not generate,(errors,generate)
        print(slug,'four Quick Edit suggestions, French, rejected missing art, same mode and reload passed',flush=True)
        ctx.close()
    browser.close()
