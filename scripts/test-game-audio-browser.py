"""Play local games and observe actual Web Audio sources, buffers and output samples."""
import argparse
import base64
import runpy
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

helpers = runpy.run_path(str(Path(__file__).with_name('test-bogdan-browser.py')))
SCENE, MODE = helpers['SCENE'], helpers['MODE']
PROBE = """() => {
  window.notes=[];window.loops=new Set();
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    notes.push({loop:this.loop,offset:args[1]||0,rate:this.playbackRate.value,seconds:this.buffer.duration});
    if(this.loop){loops.add(this);this.addEventListener('ended',()=>loops.delete(this));}
    return start.apply(this,args);
  };
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args){
    if(destination===this.context.destination && this instanceof GainNode) {
      if(!window.tap){window.tap=this.context.createAnalyser();window.recordBus=this.context.createMediaStreamDestination();}
      connect.call(this,tap);connect.call(this,recordBus);
    }
    return connect.call(this,destination,...args);
  };
  window.signal=()=>{if(!window.tap)return 0;const a=new Float32Array(tap.fftSize);tap.getFloatTimeDomainData(a);return Math.max(...a);};
}"""


def instrument(browser, origin, mobile=False):
    ctx=browser.new_context(viewport={'width':390 if mobile else 1024,'height':844 if mobile else 640},
                            has_touch=mobile,is_mobile=mobile,service_workers='block')
    ctx.add_init_script('('+PROBE+')()')
    page, paid, errors=helpers['observe_requests'](ctx,origin)
    media=[]
    page.on('response', lambda r: media.append((r.url,r.status)) if urlparse(r.url).path.endswith(('.mp3','.wav')) else None)
    return ctx,page,media,paid,errors


def check_media(media, name):
    assert any('/'+name+'-' in url and status==200 for url,status in media), (name,media)
    assert all(status in (200,206,304) for _,status in media),media


def quest(browser, origin, capture):
    ctx,p,media,paid,errors=instrument(browser,origin)
    p.goto(origin+'/#quest=village')
    p.wait_for_function(f'{SCENE}?.player?.body.blocked.down')
    assert not media and p.evaluate('notes.length')==0
    p.keyboard.press('Space')
    p.wait_for_function('loops.size===1 && signal()>.002')
    check_media(media,'ice')
    check_media(media,'effects')
    if capture:
        p.evaluate("""() => {window.chunks=[];window.rec=new MediaRecorder(recordBus.stream);
          rec.ondataavailable=e=>chunks.push(e.data);rec.start();}""")
        p.wait_for_timeout(2400)
    p.wait_for_function(f'{SCENE}.player.body.blocked.down')
    p.keyboard.press('Space')
    p.wait_for_function("notes.some(n=>!n.loop && Math.abs(n.rate-1.14)<.001 && n.offset===0)")
    p.get_by_role('button',name='Forêt à l’encre').click()
    p.wait_for_function("notes.filter(n=>n.loop).length>=2 && loops.size===1 && signal()>.002")
    check_media(media,'forest')
    p.keyboard.press('e')
    p.wait_for_function("notes.some(n=>!n.loop && Math.abs(n.offset-1.2898125)<.001)")
    if capture:
        p.wait_for_timeout(2800)
        data=p.evaluate("""() => new Promise(resolve=>{rec.onstop=()=>{const r=new FileReader();
          r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob(chunks));};rec.stop();})""")
        capture.write_bytes(base64.b64decode(data))
    button=p.get_by_role('button',name='Réglages audio')
    button.click()
    p.wait_for_function(f'{SCENE}.isGamePaused && !loops.size')
    assert p.get_by_text('Musique · Peaceful Days',exact=True).is_visible()
    p.get_by_role('checkbox',name='Couper le son').check()
    p.keyboard.press('Escape')
    p.wait_for_function(f'!{SCENE}.isGamePaused')
    p.reload()
    p.wait_for_function(f'{SCENE}?.player?.body.blocked.down')
    p.keyboard.press('Space')
    assert p.evaluate('notes.length')==0
    button.click()
    assert p.get_by_role('checkbox',name='Couper le son').is_checked()
    p.get_by_role('checkbox',name='Couper le son').uncheck()
    p.keyboard.press('Escape')
    p.wait_for_function('loops.size===1 && signal()>.002')
    assert not paid and not errors,(paid,errors)
    print('Quest: gesture unlock, real PCM, ice/forest swap, jump and melee, pause and saved device mix OK',flush=True)
    ctx.close()


def runner(browser, origin):
    ctx,p,media,paid,errors=instrument(browser,origin)
    p.goto(origin)
    p.get_by_role('button',name='Runner',exact=True).click()
    p.get_by_placeholder('e.g.',exact=False).fill('ice runner, ambiance calme')
    p.get_by_role('button',name='Generate',exact=True).click()
    p.wait_for_function(f"{MODE}?.scene.gameConfig.gameType==='runner' && loops.size===1 && !window.__GAME_IS_TRANSITIONING",timeout=35000)
    p.wait_for_function('signal()>.002')
    check_media(media,'ice')
    assert p.evaluate('Math.abs([...loops][0].playbackRate.value-.94)<.001')
    p.wait_for_function(f'{SCENE}.player.body.blocked.down')
    p.keyboard.press('Space')
    p.wait_for_function('notes.some(n=>!n.loop && n.offset===0)')
    p.evaluate(f"{SCENE}.hitObstacle({SCENE}.player,null)")
    p.wait_for_function('!loops.size && notes.some(n=>Math.abs(n.offset-4.0438125)<.001)')
    p.evaluate("window.dispatchEvent(new Event('restart-game'))")
    p.wait_for_function('loops.size===1 && notes.filter(n=>n.loop).length===2')
    assert not paid and not errors,(paid,errors)
    print('Runner: guest Generate starts music, prompt tempo, jump, defeat and restart OK',flush=True)
    ctx.close()


def arena(browser, origin):
    ctx,p,media,paid,errors=instrument(browser,origin,True)
    p.goto(helpers['share_url'](origin,dict(gameName='Relais orbital',gameType='shooter',themeKey='space',
          sourcePrompt='Relais orbital, musique futuriste intense',shooterEnemySpeed=40,worldWidth=1400,worldHeight=1000)))
    p.wait_for_function(f'{MODE}?.currentWave===1')
    fire=p.get_by_role('button',name='Fire',exact=True)
    fire.tap()
    p.wait_for_function('loops.size===1 && signal()>.002')
    check_media(media,'futuristic')
    assert p.evaluate('Math.abs([...loops][0].playbackRate.value-1.08)<.001')
    p.wait_for_function(f'{MODE}.fireCooldown<=0')
    fire.tap()
    p.wait_for_function('notes.some(n=>Math.abs(n.offset-2.1126875)<.001)')
    p.evaluate(f'{SCENE}.winGame()')
    p.wait_for_function('!loops.size && notes.some(n=>!n.loop && n.seconds>5 && n.seconds<5.4)')
    check_media(media,'victory')
    assert not paid and not errors,(paid,errors)
    print('Arena: touch fire, space soundtrack and actual decoded victory master OK',flush=True)
    ctx.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin',default='http://127.0.0.1:4188')
    parser.add_argument('--record',type=Path,help='Save the live Quest audio mix to a local WebM')
    parser.add_argument('--mode',choices=('quest','runner','arena'))
    args=parser.parse_args()
    if urlparse(args.origin).hostname not in ('127.0.0.1','localhost'): parser.error('Use a local server')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--autoplay-policy=user-gesture-required','--enable-unsafe-swiftshader'])
        if args.mode in (None,'quest'): quest(browser,args.origin,args.record)
        if args.mode in (None,'runner'): runner(browser,args.origin)
        if args.mode in (None,'arena'): arena(browser,args.origin)
        browser.close()
