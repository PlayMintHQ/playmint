import assert from 'node:assert/strict';

const prompt='Samurai in modern city with monsters';
const path='/create?'+new URLSearchParams({replay:'qualified',mode:'platformer',style:'cinematic',boss:'off',prompt});
const booted=()=>{const s=window.__PHASER_GAME?.scene.getScene('GameManagerScene');
  return s?.player?.body && s.gameConfig.artPolicy==='gemini-exact-v1' && !window.__GAME_IS_TRANSITIONING;};
const readWorld=page=>page.evaluate(()=>{
  const s=window.__PHASER_GAME.scene.getScene('GameManagerScene'), c=s.gameConfig;
  return {mode:c.gameType,style:c.artFamily,prompt:c.sourcePrompt,difficulty:c.difficulty,hearts:s.combatHealth.maxHearts??s.combatHealth.hearts,
    hashes:Object.fromEntries(Object.entries(c.assetMeta.slots).map(([k,v])=>[k,v.hash])),source:c.assetMeta.advancedWorld.sources};
});
async function contextFor(browser,origin,mobile) {
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:800}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  const art=[];
  await ctx.route('**/api/art',r=>{art.push('art');return r.abort();});
  return {ctx,page:await ctx.newPage(),art};
}
async function edit(page,description) {
  await page.getByRole('button',{name:'Quick Edit',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Quick edit'});
  await dialog.getByRole('textbox').fill(description);
  await dialog.getByRole('button',{name:'Apply',exact:true}).click();
  return dialog;
}
export async function qualifyGuest(browser,origin){
  const guest=await contextFor(browser,origin,true), {page}=guest;
  await page.goto(origin+path);
  assert.equal(await page.getByRole('textbox',{name:'Describe your game'}).inputValue(),prompt);
  await page.getByRole('button',{name:'Generate',exact:true}).click();
  await page.waitForFunction(booted,null,{timeout:45000});
  const original=await readWorld(page);
  assert.equal(original.mode,'platformer');assert.equal(original.style,'cinematic');assert.equal(original.prompt,prompt);
  assert.equal(Object.keys(original.hashes).length,9);
  console.log('RC guest Generate, Action Quest cinematic, 9 exact Gemini receipts.');
  await edit(page,'Rends le jeu plus facile, mais conserve les personnages et le décor.');
  await page.waitForFunction(()=>window.__PHASER_GAME?.scene.getScene('GameManagerScene')?.gameConfig.difficulty<=3);
  const easier=await readWorld(page);
  assert.deepEqual(easier.hashes,original.hashes);assert(easier.difficulty<original.difficulty);assert(easier.hearts>original.hearts);
  await edit(page,'Règle la vitesse du joueur à 300');
  await page.waitForFunction(()=>window.__PHASER_GAME.scene.getScene('GameManagerScene').gameModeManager.activeMode.moveSpeed===300);
  await edit(page,'Points de vie du joueur à 6');
  await page.waitForFunction(()=>window.__PHASER_GAME.scene.getScene('GameManagerScene').combatHealth.max===6);
  assert.deepEqual((await readWorld(page)).hashes,original.hashes);
  console.log('RC local edits applied to live physics: movement speed 300 and maximum health 6, same assets.');
  for (const instruction of ['Agrandis le personnage','Rapproche la caméra']) {
    const modal=await edit(page,instruction);
    await modal.getByText(/cannot change character size or camera/i).waitFor();
    await modal.getByRole('button',{name:'Close quick edit'}).click();
    assert.deepEqual((await readWorld(page)).hashes,original.hashes);
  }
  assert.equal(guest.art.length,0);
  console.log('RC guest edits: difficulty',original.difficulty,'to',easier.difficulty,'health',original.hearts,'to',easier.hearts,'nine assets identical, two unsupported edits preserve the game, zero broker calls.');
  return {...guest,easier};
}
export async function qualifyAccount(browser,origin,guest,credentials){
  const {page,ctx,easier}=guest;
  const saves=[];
  page.on('response',r=>{if(r.request().method()==='POST' && r.url().includes('/rest/v1/games'))saves.push(r.status());});
  await page.getByRole('button',{name:'Save to My Games',exact:true}).first().click();
  const auth=page.locator('.pm-auth__dialog, [aria-labelledby="pm-auth-title"]').first();
  await auth.locator('input[type=email]').fill(credentials.email);
  await auth.locator('input[type=password]').fill(credentials.password);
  await auth.locator('button[type=submit]').click();
  await page.waitForFunction(()=>Boolean(window.__GAME_LIVE_CONFIG?.savedGameId),null,{timeout:30000});
  assert.deepEqual((await readWorld(page)).hashes,easier.hashes);
  const id=await page.evaluate(()=>window.__GAME_LIVE_CONFIG.savedGameId);
  assert.deepEqual(saves,[201]);
  console.log('RC sign-in to save: same nine assets, one private row.');
  await page.goto(origin+'/my-games');
  const card=page.locator('.pm-library__card').first();
  await card.waitFor();
  assert.equal(await page.locator('.pm-library__card').count(),1);
  assert(await card.locator('img').evaluate(i=>i.complete && i.naturalWidth>0));
  await card.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(booted);
  assert.deepEqual((await readWorld(page)).hashes,easier.hashes);
  assert.equal((await readWorld(page)).difficulty,easier.difficulty);
  console.log('RC My Games: saved frame and edited game reopened.');
  await page.goto(origin+'/my-games');
  await card.getByRole('button',{name:'Copy Link'}).click();
  await page.getByRole('button',{name:'Make public & copy link'}).click();
  await card.getByText(/Copied/).first().waitFor();
  const url=await page.evaluate(()=>navigator.clipboard.readText());
  assert.equal(new URL(url).pathname,'/g/'+id);
  const other=await contextFor(browser,origin,false);
  await other.page.goto(url);
  const play=other.page.getByRole('button',{name:'Play Game',exact:true}).last();
  await play.waitFor();await play.click();await other.page.waitForFunction(booted);
  const reopened=await readWorld(other.page);
  assert.equal(reopened.prompt,prompt);assert.deepEqual(reopened.hashes,easier.hashes);assert.equal(reopened.difficulty,easier.difficulty);
  assert.equal(guest.art.length+other.art.length,0);
  const counters=await other.page.evaluate(()=>JSON.parse(localStorage.getItem('PM_BETA_ACTIONS')));
  assert(counters.opened>=1 && counters.started>=1);
  const shared=await page.evaluate(()=>JSON.parse(localStorage.getItem('PM_BETA_ACTIONS')).shared);
  assert(shared>=1);
  console.log('RC My Games: actual frame thumbnail, reopened edited game, clipboard link played from independent guest, open/start/share counters and zero artwork calls.');
  await other.ctx.close();await ctx.close();
}
