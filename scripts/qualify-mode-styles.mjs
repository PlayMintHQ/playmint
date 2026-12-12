// Explicit mobile qualification. Paid calls are available only in the staging run.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {preview} from 'vite';
import art from '../api/art.js';
import {betaBranch} from '../server/artLedger.js';
import {qualifiedWorlds} from '../src/game/advanced/qualifiedWorlds.js';
import {approvedGeminiArt,surpriseBrief} from '../src/game/advanced/geminiArt.js';
import {fixture} from './art-provider-double.mjs';
import {launchStagingBrowser} from './staging-browser.mjs';

const cacheOnly=process.argv[2]==='--staging-cache';
const staging=cacheOnly || process.argv[2]==='--live-staging';
assert.ok(staging || process.argv[2]==='--simulate');
if(staging){
  assert.ok(betaBranch(process.env));
  assert.equal(process.env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
}
const modes={runner:'Runner',platformer:'Action Quest',shooter:'Shooter Arena'};
const families={illustrated:'Illustrated',cinematic:'Cinematic',pixel:'Pixel Art'};
const prompts={runner:'A courier races across the copper rooftops of a seaside observatory.',
  platformer:'A lighthouse keeper explores a moonlit harbor with glass crabs.',
  shooter:'A rescue drone faces clockwork beetles in a submerged observatory.'};
const work=await mkdtemp(join(tmpdir(),'playmint-mode-styles-'));
let browser,server,providerPaused=false;
const failures=[];
async function exercise(page,mode,desktop){
  if(mode==='shooter'){
    await page.evaluate(()=>{
      const m=window.qaScene.gameModeManager.activeMode;
      if(m.manualAim)throw Error('Default aim assist unavailable');
      const group=m.projectiles,acquire=group.get;
      window.qaShots=0;
      group.get=function(...args){window.qaShots++;return acquire.apply(this,args);};
    });
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(()=>window.qaShots),0);
    if(desktop){await page.keyboard.down('f');await page.waitForTimeout(100);await page.keyboard.up('f');}
    else await page.getByRole('button',{name:'Fire',exact:true}).tap();
    await page.waitForFunction(()=>window.qaShots>0,null,{timeout:3000});
    return;
  }
  if(mode==='runner'){
    const before=await page.evaluate(()=>window.qaScene.floor.tilePositionX);
    await page.waitForFunction(x=>Math.abs(window.qaScene.floor.tilePositionX-x)>2,before,{timeout:4000});
  }else{
    const before=await page.evaluate(()=>window.qaScene.player.x);
    await page.keyboard.down('ArrowRight');
    try{await page.waitForFunction(x=>window.qaScene.player.x>x+3,before,{timeout:4000});}
    finally{await page.keyboard.up('ArrowRight');}
  }
  await page.waitForFunction(()=>{const b=window.qaScene.player.body;return b.touching.down || b.blocked.down;},null,{timeout:5000});
  const y=await page.evaluate(()=>window.qaScene.player.y);
  if(desktop)await page.keyboard.press('Space');
  else await page.getByRole('button',{name:'Jump',exact:true}).tap();
  await page.waitForFunction(start=>window.qaScene.player.y<start-3,y,{timeout:3000});
}
async function check(mode,family,kind,text,selection,desktop=false){
  const ctx=await browser.newContext({viewport:desktop?{width:1280,height:800}:{width:390,height:844},hasTouch:!desktop,isMobile:!desktop,serviceWorkers:'block'});
  const origin='http://127.0.0.1:4426',operations=[],legacy=[],errors=[];
  try{
    const lab=kind==='simulated'?fixture({geminiOnly:true,providerNames:['gemini']}):null;
    if(lab){
      const respond=lab.providers.json;
      lab.providers.json=async(provider,prompt,image,schema,...rest)=>schema?.properties?.requests
        ? {value:{requests:[]},cost:1,model:'fixture-gameplay'}
        : respond(provider,prompt,image,schema,...rest);
    }
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(['data:','blob:'].includes(url.protocol))return route.continue();
      if(url.origin!==origin)return route.abort();
      if(/^\/(assets\/(themes|advanced|bosses|atlas)\/|comparisons\/gemini-preview\/library\/)/.test(url.pathname))legacy.push(url.pathname);
      if(url.pathname!=='/api/art')return url.pathname.startsWith('/api/')?route.abort():route.continue();
      const body=req.postDataJSON();
      let status,data;
      if(kind==='cache'){operations.push({action:body.action,calls:[]});return route.abort();}
      if(lab){
        try{data=await lab.broker(body,'style-matrix');status=200;}
        catch(e){data={error:e.message,code:e.code};status=e.status||500;}
      }else{
        const host=process.env.VERCEL_URL;
        await art({method:'POST',headers:{host,origin:'https://'+host,'content-type':'application/json','x-pm-art-cache':req.headers()['x-pm-art-cache']},
          socket:{remoteAddress:'playmint-staging-mode-style-qa'},body},{
          setHeader(){},status(s){status=s;return this;},json(v){data=v;}
        });
      }
      operations.push({action:body.action,status,calls:data.calls?.map(c=>c.operation)||[]});
      if(!lab && status===402 && /Gemini credits are depleted/.test(data.error))providerPaused=true;
      return route.fulfill({status,json:data});
    });
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    const query=selection?new URLSearchParams({replay:'qualified',mode,style:family,prompt:text,...(selection.bossEnabled===false?{boss:'off'}:{})}):'';
    await page.goto(origin+'/create?'+query);
    const press=button=>desktop?button.click():button.tap();
    const modeButton=page.locator('.mode-bubble.playable').filter({hasText:modes[mode]});
    if(await modeButton.getAttribute('aria-pressed')!=='true')await press(modeButton);
    await press(page.locator('.pm-visual-profile').filter({hasText:families[family]}));
    await page.getByRole('textbox',{name:'Describe your game'}).fill(text);
    await press(page.getByRole('button',{name:selection?'Play cached game':'Generate',exact:true}));
    const result=await page.waitForFunction(()=>{
      const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
      if(s?.player?.body && s.gameConfig.artPolicy==='gemini-exact-v1' && !window.__GAME_IS_TRANSITIONING){window.qaScene=s;return 'ready';}
      return [...document.querySelectorAll('.pm-art-issue,.pm-toast')].filter(e=>e.getClientRects().length).map(e=>e.innerText.trim()).find(Boolean);
    },null,{timeout:kind==='live'?18*60000:50000});
    const message=await result.jsonValue();
    if(kind==='live' && providerPaused){assert.match(message,/credits are depleted/);console.log('MATRIX PROVIDER 402',mode,family);return;}
    assert.equal(message,'ready');
    const config=await page.evaluate(()=>{
      const s=window.qaScene,c=s.gameConfig;
      return {mode:c.gameType,style:c.artFamily,prompt:c.sourcePrompt,player:s.player.texture.key,slots:c.assetMeta.slots};
    });
    assert.equal(config.mode,mode);assert.equal(config.style,family);assert.equal(config.prompt,text || surpriseBrief(mode));
    assert.equal(config.player,'dyn_player');
    assert.ok(Object.entries(config.slots).length>=6 && Object.entries(config.slots).every(([role,asset])=>approvedGeminiArt(asset,role,mode,family)));
    if(kind==='cache'){
      assert.deepEqual(operations,[]);
      assert.ok(Object.values(config.slots).every(s=>s.source==='generated-cache' || s.source==='cache'));
    }
    else assert.ok(operations.some(o=>o.action==='plan') && operations.some(o=>o.action==='render'));
    await exercise(page,mode,desktop);
    assert.deepEqual(errors,[]);assert.deepEqual(legacy,[]);
    console.log('MATRIX PASS',mode,family,kind,text?'prompt':'empty',Object.keys(config.slots).length,'assets',operations.flatMap(o=>o.calls).length,'provider operations',desktop?'desktop':'mobile');
  }catch(e){
    failures.push([mode,family,kind,text?'prompt':'empty']);
    console.error('MATRIX FAIL',...failures.at(-1),String(e.message).slice(0,350),JSON.stringify(operations.slice(-2)));
  }finally{await ctx.close();}
}
try{
  if(staging)browser=await launchStagingBrowser(work);
  else{
    const {chromium}=await import(process.env.PM_QA_PLAYWRIGHT_MODULE || 'playwright-core');
    browser=await chromium.launch({executablePath:process.env.PM_QA_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']});
  }
  server=await preview({configFile:false,logLevel:'error',preview:{host:'127.0.0.1',port:4426,strictPort:true}});
  if(staging){
    for(const slug of ['runner-volcano','castle','shooter-three-quarter','']){
      const world=qualifiedWorlds.find(w=>w.slug===slug);
      await check(world.mode,world.artFamily,'cache',world.prompt,world);
    }
  }
  if(cacheOnly)for(const mode of Object.keys(modes))await check(mode,'pixel','cache','',null,true);
  for(const family of Object.keys(families))for(const mode of Object.keys(modes)){
    if(!staging)for(const text of [prompts[mode],''])await check(mode,family,'simulated',text);
    else if(!cacheOnly && !providerPaused)await check(mode,family,'live',prompts[mode]);
  }
  assert.deepEqual(failures,[]);
  console.log('MATRIX END',providerPaused?'cold generation awaiting provider credit':'requested checks complete');
}finally{
  await browser?.close();await server?.httpServer.close();await rm(work,{recursive:true,force:true});
}
