// Prepared sources are preview candidates, not approved commercial assets.
// Keep the original decoded images; never reuse an unrelated actor as a hero.
const neutral=new Set(['loot_heart','loot_shield','loot_melee','loot_gem','loot_magnet','loot_double','loot_chest','loot_chest_open']);
const scenery=new Set(['background_far','floor','platform','obstacle']);
const norm=s=>String(s||'').trim();
export function preparedSourcePlan(prepared,config,prompt,requested){
 const images={},meta={};
 if(!prepared)return {images,meta,reused:[],missing:requested};
 if(prepared.mode!==config.gameType||prepared.family!==config.artFamily||prepared.prompt!==norm(prompt)||prepared.commerciallyApproved!==false||config.artFamily!=='retro'||!['runner','platformer'].includes(config.gameType))throw Error('Prepared art does not match the requested preview.');
 for(const raw of requested){
  const s=raw==='player_sheet'?'player':raw;
  if(!scenery.has(s)&&!neutral.has(s))continue;
  const im=prepared.preloadedImages?.[s],m=prepared.meta?.[s];
  if(!prepared.ready?.includes(s)||!im||m?.provider!=='catalog'||m.dropped||m.visualQuality?.status==='invalid'||m.frames)continue;
  if((im.naturalWidth||im.width)!==m.width||(im.naturalHeight||im.height)!==m.height||!(m.width>0&&m.height>0))continue;
  if(scenery.has(s)&&(m.medium!=='atlas-composite-preview'||m.family!=='retro'||m.view!=='side'||!m.sources?.length))continue;
  if(neutral.has(s)&&!(/^[a-f0-9]{64}$/.test(m.sourceSha256||'')))continue;
  images[s]=im;meta[s]={...m,source:'catalog',previewSourceOnly:true};
 }
 // Keep the paired chest appearance, not an isolated mismatched state.
 if(neutral.has('loot_chest')&&!!images.loot_chest!==!!images.loot_chest_open){delete images.loot_chest;delete images.loot_chest_open;delete meta.loot_chest;delete meta.loot_chest_open;}
 return {images,meta,reused:Object.keys(images),missing:requested.filter(s=>!images[s==='player_sheet'?'player':s])};
}
export function targetedMotionSlots(mode,requested){
 return [...new Set(requested.map(s=>s==='player_sheet'?'player':s).filter(s=>s==='player'||(mode!=='runner'&&['enemy','boss'].includes(s))))];
}
