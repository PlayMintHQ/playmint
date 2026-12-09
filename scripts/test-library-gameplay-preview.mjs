// Real browser checks for the private, zero-credit library route.
// Run with Playwright installed: node scripts/test-library-gameplay-preview.mjs
// PLAYMINT_PREVIEW_URL is the exact preview origin; access URL is optional,
// supplied through a secret environment variable, never committed or printed.
// This suite does NOT certify visual quality, commercial rights or prompt AI.
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
const origin=new URL(process.env.PLAYMINT_PREVIEW_URL).origin;
const access=process.env.PLAYMINT_PREVIEW_ACCESS_URL||origin;
assert.equal(new URL(access).origin,origin);
const modes=[['Runner','runner'],['Action Quest','platformer'],['Shooter Arena','shooter']];
const families=['retro','illustrated','cinematic'];
const browser=await chromium.launch({headless:true});
let failures=0,passed=0,attemptedAI=0;
try{
 for(const mobile of [true,false]){
  const context=await browser.newContext(mobile?{...devices['Pixel 7']}:{viewport:{width:1280,height:800}});
  // Never run a paid image request or publish anything in this suite.
  await context.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(/^\/api\/(generate|animate)(?:\/|$)/.test(path)){attemptedAI++;return route.abort();}
   if(route.request().method()!=='GET')return route.abort();
   return route.continue();
  });
  await context.addInitScript(()=>{window.qaScene=()=>window.__PHASER_GAME?.scene.getScenes(true)[0]});
  const page=await context.newPage();
  await page.goto(access,{waitUntil:'domcontentloaded'});
  for(const [name,mode] of modes)for(const family of families){
   const errors=[],listener=e=>errors.push(String(e.message).slice(0,200));
   page.on('pageerror',listener);
   try{
    await page.goto(origin,{waitUntil:'domcontentloaded',timeout:15000});
    const selector=page.getByText(name,{exact:true}).first();
    if(!await selector.isVisible())await page.getByRole('button',{name:'Create',exact:true}).first().click();
    await selector.click({timeout:10000});
    await page.locator('select').filter({has:page.locator('option[value="'+family+'"]')}).first().selectOption(family);
    // Previous text must not accidentally turn a library test into a paid run.
    await page.locator('#pm-beta-prompt').fill('Previous unrelated custom description');
    await page.getByRole('button',{name:'Play instant library preview — no AI credits',exact:true}).click();
    const tap=page.getByRole('button',{name:'Tap to Play',exact:true});
    const button=page.getByRole('button',{name:mode==='shooter'?/^Fire/:/^Jump$/}).first();
    await tap.or(mobile?button:page.locator('canvas')).first().waitFor({timeout:18000});
    if(await tap.isVisible())await (mobile?tap.tap():tap.click());
    if(mobile)await button.waitFor({timeout:10000});
    await page.waitForFunction(()=>!!window.qaScene()?.gameModeManager?.activeMode&&!!window.qaScene()?.player?.body);
    const state=await page.evaluate(()=>{
     const s=qaScene(),c=window.__GAME_LIVE_CONFIG;
     return {mode:c?.gameType,family:c?.artFamily,player:!!c?.preloadedImages?.player,library:c?.assetMeta?.automaticCreation?.source,reviewOnly:c?.assetMeta?.automaticCreation?.reviewOnly,over:!!s.isGameOver};
    });
    assert.deepEqual(state,{mode,family,player:true,library:'library',reviewOnly:true,over:false});
    if(mode==='shooter'){
     await page.evaluate(()=>{const m=qaScene().gameModeManager.activeMode;window.qaShots=0;const f=m.spawnProjectileToward.bind(m);m.spawnProjectileToward=(...args)=>{window.qaShots++;return f(...args)}});
     await page.waitForTimeout(500);
     assert.equal(await page.evaluate(()=>window.qaShots),0,'automatic fire');
     if(mobile)await button.tap();else await page.keyboard.press('KeyF');
     await page.waitForTimeout(300);
     const shots=await page.evaluate(()=>window.qaShots);
     assert.equal(shots,1,'one trigger press');
     await page.waitForTimeout(650);
     assert.equal(await page.evaluate(()=>window.qaShots),shots,'fire after release');
    }else{
     await page.waitForFunction(()=>{const b=qaScene()?.player?.body;return b?.blocked.down||b?.touching.down},{},{timeout:7000});
     await page.evaluate(()=>{const s=qaScene();window.qaJump=0;s.events.on('postupdate',()=>{if(s.player?.body?.velocity.y< -100)window.qaJump++})});
     if(mobile)await button.tap();else await page.keyboard.press('Space');
     await page.waitForTimeout(350);
     assert.ok(await page.evaluate(()=>window.qaJump>0),'jump input');
     if(mode==='runner'){
      const distinct=await page.evaluate(()=>{
       const s=qaScene(),m=s.gameModeManager.activeMode;
       const hazards=m.obstacles?.getChildren()||[],pickups=m.coins?.getChildren()||[];
       return !hazards.some(h=>pickups.some(p=>h.texture?.key===p.texture?.key));
      });
      assert.equal(distinct,true,'hazard/pickup texture keys must not overlap');
     }
    }
    assert.deepEqual(errors,[]);
    passed++;console.log(JSON.stringify({device:mobile?'mobile':'desktop',mode,family,pass:true}));
   }catch(error){failures++;console.log(JSON.stringify({device:mobile?'mobile':'desktop',mode,family,pass:false,error:String(error.message).split('Call log:')[0].replace(/https?:\/\/[^\s]+/g,'[redacted]').slice(0,250)}));}
   finally{page.off('pageerror',listener);}
  }
  await context.close();
 }
}finally{await browser.close();}
console.log(JSON.stringify({passed,failures,attemptedAI,scope:'library-start-and-primary-controls-only'}));
assert.equal(attemptedAI,0,'unexpected paid request');
assert.equal(failures,0);
