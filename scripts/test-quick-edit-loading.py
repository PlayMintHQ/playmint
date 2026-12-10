"""Verify guest edits, atomicity and real asset loading/cancellation in tactile Chromium."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--url',required=True)
parser.add_argument('--out',type=Path,required=True)
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
origin=args.url.rstrip('/')

with sync_playwright() as pw:
    with pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']) as browser:
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        errors,paid=[],[]
        def route(r):
            address=r.request.url
            if '/api/generate' in address or '/api/animate' in address:paid.append(address)
            if address.startswith((origin+'/','data:','blob:')) and '/api/' not in address:r.continue_()
            else:r.abort()
        ctx.route('**/*',route)
        page=ctx.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(12000)
        page.goto(origin+'/examples/quest-loot.html')
        ready="""world=>{const sc=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
        if(!sc?.player?.body || !sc.gameModeManager?.activeMode?.enemies?.countActive(true) || window.__GAME_IS_TRANSITIONING ||
          sc.gameConfig.assetMeta?.advancedWorld?.brief.environment!==world)return false;window.s=sc;return true}"""
        page.wait_for_function(ready,arg='forest')
        btn=page.get_by_role('button',name='Quick Edit',exact=True)
        edit=page.get_by_role('dialog',name='Quick edit')
        load=page.get_by_role('dialog',name='Updating your game')
        def submit(text):
            edit.get_by_role('textbox').fill(text)
            edit.get_by_role('button',name='Apply',exact=True).tap()
        btn.tap()
        submit('Mets la nuit et donne-moi 5 cœurs et remplace les ennemis par des ninjas')
        edit.wait_for(state='hidden')
        page.wait_for_function("s.gameConfig.quickLighting==='night' && s.combatHealth.max===5 && s.gameConfig.quickEnemy==='ninja'")
        page.reload()
        page.wait_for_function(ready,arg='forest')
        assert page.evaluate("s.gameConfig.quickLighting==='night' && s.gameConfig.quickEnemy==='ninja' && s.combatHealth.max===5")
        btn.tap()
        submit('Make it day and invent a flying piano')
        edit.get_by_role('alert').wait_for()
        assert page.evaluate("s.gameConfig.quickLighting==='night'")
        edit.get_by_role('button',name='Cancel').tap()
        btn.tap()
        assert 'piano' in edit.get_by_role('textbox').input_value()
        # Hold one real texture response in the test browser. Production code
        # never delays an edit to show the mini-game.
        page.evaluate("""() => {
          const fetchNow=window.fetch.bind(window);
          const barrier=new Promise(resolve=>window.releaseTexture=resolve);
          window.fetch=async (input,opts)=>{
            if(String(input).includes('/assets/advanced/space-floor'))await barrier;
            return fetchNow(input,opts);
          };
        }""")
        submit('Space world with aliens')
        load.wait_for()
        spark=load.get_by_role('button',name='Collect a spark')
        spark.tap()
        spark.press('Enter')
        load.get_by_text('✦ 2',exact=True).wait_for()
        page.screenshot(path=str(args.out/'quick-edit-loading.png'))
        load.get_by_role('button',name='Cancel edit').tap()
        edit.wait_for()
        edit.get_by_role('button',name='Apply').wait_for()
        page.evaluate('releaseTexture()')
        assert page.evaluate("s.gameConfig.assetMeta.advancedWorld.brief.environment==='forest' && s.gameConfig.quickEnemy==='ninja'")
        assert edit.get_by_role('textbox').input_value()=='Space world with aliens'
        submit('Space world with aliens and make it day')
        page.wait_for_function(ready,arg='space')
        assert page.evaluate("s.gameConfig.quickLighting==='day' && s.gameConfig.gameType==='platformer'")
        # Edit a completed game directly from the victory screen.
        page.evaluate('s.winGame()')
        page.locator('.go-overlay').get_by_role('button',name='Quick Edit').tap()
        submit('Give me 7 hearts')
        page.wait_for_function(ready,arg='space')
        page.wait_for_function("!s.isGameOver && s.combatHealth.max===7")
        assert not errors and not paid,(errors,paid)
        print('Guest, combined FR edit, reload, atomic unknown clause, retained draft, pointer and keyboard sparks, cancel and retry, edit after victory, mode preserved. No generation calls.')
