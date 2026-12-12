// Explicit, billable end-to-end check of the built guest creator in the staging environment.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {preview} from 'vite';
import art from '../api/art.js';
import {betaBranch} from '../server/artLedger.js';
import {launchStagingBrowser} from './staging-browser.mjs';

const [flag,prompt,scenario]=process.argv.slice(2);
assert.equal(flag,'--live-staging');
assert.ok(prompt?.trim() && betaBranch(process.env));
assert.equal(process.env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
const quest=scenario==='quest-network';
const host=process.env.VERCEL_URL;
assert.ok(host);
const work=await mkdtemp(join(tmpdir(),'playmint-guest-arena-'));
const origin='http://127.0.0.1:4418';
let browser,server;
try{
  browser=await launchStagingBrowser(work);
  server=await preview({configFile:false,logLevel:'error',preview:{host:'127.0.0.1',port:4418,strictPort:true}});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const operations=[];
  let droppedPlan,droppedRender,recovered=false;
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.protocol==='data:' || url.protocol==='blob:')return route.continue();
    if(url.origin!==origin)return route.abort();
    if(url.pathname!=='/api/art')return url.pathname.startsWith('/api/')?route.abort():route.continue();
    const body=req.postDataJSON();
    assert.ok(['gameplay','plan','render'].includes(body.action));
    if(quest && body.action==='plan' && !droppedPlan){
      droppedPlan=body.run;return route.abort('connectionreset');
    }
    if(quest && body.action==='plan')assert.equal(body.run,droppedPlan);
    let status=500,data;
    // The test browser is an ordinary guest. Only this in-process staging API adapter
    // has credentials, and it accepts the same JSON requests as the deployed API.
    await art({method:'POST',headers:{host,origin:'https://'+host,'content-type':'application/json','x-pm-art-cache':req.headers()['x-pm-art-cache']},
      socket:{remoteAddress:'playmint-staging-guest-arena-test'},body},{
      setHeader(){},status(code){status=code;return this;},json(value){data=value;}
    });
    const calls=(data.calls || []).map(call=>call.operation);
    operations.push(...calls);
    console.log('ARENA GUEST',body.action,status,data.asset?.role || '',data.source || '',calls.join(','),data.error || '');
    if(quest && body.action==='render' && status===200 && data.asset && !droppedRender){
      droppedRender=body.ticket;return route.abort('connectionreset');
    }
    if(quest && body.ticket && body.ticket===droppedRender){
      assert.deepEqual(calls,[]);assert.equal(data.source,'generated-cache');recovered=true;
    }
    return route.fulfill({status,json:data});
  });
  const page=await ctx.newPage();
  await page.goto(origin+'/create');
  await page.waitForFunction(()=>{const imgs=[...document.querySelectorAll('.mode-bubble.playable img')];return imgs.length===3&&imgs.every(img=>img.complete&&img.naturalWidth>0);});
  await page.locator('.mode-bubble.playable').filter({hasText:quest?'Action Quest':'Shooter Arena'}).tap();
  await page.getByRole('textbox',{name:'Describe your game'}).fill(prompt);
  await page.getByRole('button',{name:'Generate',exact:true}).tap();
  const outcome=await page.waitForFunction(()=>{
    const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
    if(s?.player?.body && s.gameConfig.artPolicy==='gemini-exact-v1' && !window.__GAME_IS_TRANSITIONING)return 'ready';
    return [...document.querySelectorAll('.pm-art-issue,.pm-toast')].filter(e=>e.getClientRects().length).map(e=>e.innerText.trim()).find(Boolean);
  },null,{timeout:18*60000});
  assert.equal(await outcome.jsonValue(),'ready');
  if(quest){
    const game=await page.evaluate(()=>{
      const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),c=s.gameConfig;
      return {mode:c.gameType,style:c.artFamily,prompt:c.sourcePrompt,slots:Object.keys(c.assetMeta.slots),world:c.assetMeta.advancedWorld.brief.environment};
    });
    assert.equal(game.mode,'platformer');assert.equal(game.style,'pixel');assert.equal(game.prompt,prompt);
    assert.ok(game.slots.includes('collectible') && game.slots.includes('player') && recovered);
    console.log('QUEST PLAYABLE',JSON.stringify(game),'three thumbnails decoded; plan connection restored; lost render response recovered with zero additional model calls');
  }else{
  const game=await page.evaluate(()=>{
    const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'),a=s.gameConfig.assetMeta,m=s.gameModeManager.activeMode;
    return {mode:s.gameConfig.gameType,prompt:s.gameConfig.sourcePrompt,style:s.gameConfig.artFamily,
      variant:s.gameConfig.shooterEnemyVariant,slots:Object.keys(a.slots),
      active:[...new Set(m.enemies.getChildren().filter(e=>e.active).map(e=>e.texture.key))],
      subjects:Object.fromEntries(['player','enemy','heavy','boss'].map(k=>[k,a.slots[k]?.subject]))};
  });
  assert.equal(game.mode,'shooter');assert.equal(game.style,'pixel');assert.equal(game.prompt,prompt);
  assert.ok(game.active.includes('dyn_enemy'));
  if(game.variant)assert.ok(game.active.includes('dyn_heavy'));
  await page.evaluate(()=>{
    const mode=window.__PHASER_GAME.scene.getScene('GameManagerScene').gameModeManager.activeMode;
    if(mode.manualAim)throw Error('Expected the default aim assist');
    const group=mode.projectiles,acquire=group.get;
    window.__qaPlayerShots=0;
    group.get=function(...args){window.__qaPlayerShots++;return acquire.apply(this,args);};
  });
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>window.__qaPlayerShots),0);
  await page.getByRole('button',{name:'Fire',exact:true}).tap();
  await page.waitForFunction(()=>window.__qaPlayerShots>0,null,{timeout:5000});
  console.log('ARENA FIRE: idle with aim assist, then projectile on touch');
  console.log('ARENA PLAYABLE',JSON.stringify({slots:game.slots,active:game.active,subjects:game.subjects,operations}));
  }
}finally{
  await browser?.close();
  await server?.httpServer.close();
  await rm(work,{recursive:true,force:true});
}
