"""Submit real guest requests from Home and Create on an isolated compiled preview."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',required=True,type=Path)
args=parser.parse_args()
origin=args.url.rstrip('/')
assert urlparse(origin).hostname in ('localhost','127.0.0.1')
args.out.mkdir(parents=True,exist_ok=True)
ready="""()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
  if(!s?.player?.body || !s.gameModeManager?.activeMode || window.__GAME_IS_TRANSITIONING)return false;
  window.s=s;return true}"""
snapshot="""()=>{const g=s.gameConfig,a=g.assetMeta,b=a?.advancedWorld?.brief;return {
   mode:g.gameType,profile:g.visualProfile,source:g.sourcePrompt,world:b?.environment,
   player:b?.player,enemy:g.quickEnemy||b?.enemy,hearts:s.combatHealth?.max,lighting:g.quickLighting,
   collectible:b?.collectible,platform:a?.slots?.platform?.id, route:a?.run?.tier,
   quick:g.quickStartWorld,texture:s.player.texture.key,cost:a?.cost?.estUsd||0}}"""
with sync_playwright() as pw, pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    errors=[];blocked=[];results=[]
    def intercept(route):
        u=urlparse(route.request.url)
        if u.path.startswith(('/api/art','/api/generate','/api/animate','/__local-art-brief')):blocked.append(u.path)
        if u.scheme in ('data','blob') or route.request.url.startswith(origin+'/') and not u.path.startswith(('/api/','/__local-art-brief')): route.continue_()
        else:route.abort()
    ctx.route('**/*',intercept)
    p=ctx.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    mode_names={'runner':'Runner','shooter':'Shooter Arena','platformer':'Action Quest'}
    def start(route,selected,text,expected,button='Generate',advanced=True):
        p.goto(origin+route+('?profile=advanced' if advanced else ''))
        if advanced:
            assert p.get_by_role('button',name='Auto',exact=True).get_attribute('aria-pressed')=='true'
        if selected:p.locator('.mode-bubble.playable').filter(has_text=mode_names[selected]).tap()
        p.get_by_role('textbox',name='Describe your game').fill(text)
        p.get_by_role('button',name=button,exact=True).tap()
        if expected is None:
            p.locator('.pm-art-issue').wait_for()
            assert p.get_by_role('textbox',name='Describe your game').input_value()==text and not p.locator('canvas').count()
            results.append({'route':route,'description':text,'status':'blocked'});return
        p.wait_for_function(ready,timeout=30000)
        row=p.evaluate(snapshot)
        assert all(row[k]==v for k,v in expected.items()),(expected,row)
        if advanced:
            assert row['profile']=='advanced' and row['world'] and row['texture']=='dyn_player' and row['quick'] is None,row
            assert row['route'] in ('library','exact') and row['cost']==0,row
            if text.strip():assert row['source']==text.strip(),row
        results.append({'route':route,'description':text,'selected':selected,'button':button,'result':row})
        return row
    def edit(text):
        p.get_by_role('button',name='Quick Edit',exact=True).tap()
        dialog=p.get_by_role('dialog',name='Quick edit')
        dialog.get_by_role('textbox').fill(text)
        dialog.get_by_role('button',name='Apply',exact=True).tap()
        return dialog
    first=start('/','shooter','',{'mode':'shooter','world':'rooftop'})
    p.wait_for_function('!s.cameras.main.fadeEffect.isRunning')
    p.screenshot(path=str(args.out/'genre-seul-shooter.jpg'),quality=85)
    again=start('/create','shooter','   ',{'mode':'shooter'})
    assert first['world']!=again['world']
    start('/create','runner','',{'mode':'runner'})
    start('/','platformer','',{'mode':'platformer'})
    assert start('/',None,'',{})['mode'] in mode_names
    start('/create','shooter','',{'mode':'shooter'},button='Quick Start')
    start('/',None,'Jeu de tir dans une ville japonaise avec des robots et 5 cœurs.',
          {'mode':'shooter','world':'japan','enemy':'robot','hearts':5})
    from_text=start('/',None,'Dans une ville japonaise, un astronaute affronte des robots avec des cristaux.',
                    {'world':'japan','player':'astronaut','enemy':'robot','collectible':'gem'})
    assert from_text['mode'] in mode_names
    start('/create','runner','Glacier with spiders and coins',
          {'mode':'runner','world':'ice','enemy':'spider','collectible':'coin'},button='Quick Start')
    start('/create',None,'Ice quest with spiders',{'mode':'platformer','world':'ice','enemy':'spider'})
    start('/create',None,'Shooter Arena with 4 hearts',{'mode':'shooter','hearts':4})
    start('/', 'platformer','Runner in the forest with spiders',{'mode':'platformer','world':'forest'})
    d=edit('Change this into a Japanese city with robots and 6 hearts')
    d.wait_for(state='hidden')
    p.wait_for_function("""()=>{const g=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
        if(!g?.player?.body || g.gameConfig.assetMeta?.advancedWorld?.brief.environment!=='japan' || window.__GAME_IS_TRANSITIONING)return false;
        window.s=g;return g.gameConfig.gameType==='platformer' && g.combatHealth.max===6}""")
    edited=p.evaluate(snapshot)
    assert edited['enemy']=='robot',edited
    results.append({'edit':'Japanese city, robots, 6 hearts','result':edited})
    d=edit('Make it night and invent a flying piano')
    d.get_by_role('alert').wait_for()
    assert d.get_by_role('textbox').input_value()=='Make it night and invent a flying piano'
    assert p.evaluate(snapshot)==edited
    results.append({'edit':'Make it night and invent a flying piano','status':'blocked atomically'})
    d.get_by_role('button',name='Cancel').tap()
    d=edit('Set player speed to 310 and make it night')
    d.wait_for(state='hidden')
    p.wait_for_function("s.gameConfig.actionWalkSpeed===310 && s.gameConfig.quickLighting==='night'")
    results.append({'edit':'Speed 310 and night','status':'applied'})
    start('/',None,'Shooter Arena in a submerged opal observatory',None)
    start('/create','shooter','',{'mode':'shooter'},advanced=False)
    assert not errors and not blocked,(errors,blocked)
    (args.out/'outcomes.json').write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n')
    print(len(results),'guest journeys passed, zero provider requests.')
