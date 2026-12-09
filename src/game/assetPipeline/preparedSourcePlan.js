import {genericRewardAllowed} from './unifiedSourceLibrary.js';
// Prepared sources are preview candidates, not approved commercial assets.
// Keep the original decoded images; never reuse an unrelated actor as a hero.
const neutral=new Set(['loot_heart','loot_shield','loot_melee','loot_gem','loot_magnet','loot_double','loot_chest','loot_chest_open']);
const scenery=new Set(['background_far','floor','platform','obstacle']);
const norm=s=>String(s||'').trim();
// A default functional icon may be retained only when the user has not
// specified a different object, reward, projectile, weapon or material.
// Conservative bilingual guard: an explicit request remains unresolved.
export function mayReuseDefaultProp(slot,prompt){
 const p=norm(prompt).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(slot==='collectible')return !/\b(collect\w*|pick\s*up|pickup\w*|ramass\w*|recuper\w*|reward\w*|recompens\w*|treasure\w*|tresor\w*|coin\w*|gem\w*|crystal\w*|crist\w*|piec\w*|gold|argent|rub\w*|emerald\w*|diamond\w*|diamant\w*|key\w*|cle\w*|artifact\w*|artefact\w*|relic\w*|reliqu\w*|loot\w*|butin)\b/.test(p);
 if(slot==='projectile')return !/\b(projectil\w*|shoot\w*|shot\w*|tir\w*|gun\w*|weapon\w*|arme\w*|arrow\w*|flech\w*|bow\w*|arc|bullet\w*|ball\w*|laser\w*|magic\w*|magi\w*|spell\w*|sort\w*|fire\w*|flam\w*|ice|glace|poison\w*|energy|energie|sword\w*|epee\w*|axe\w*|hache\w*|spear\w*|lance\w*|throw\w*|jet\w*)\b/.test(p);
 return false;
}
export function preparedSourcePlan(prepared,config,prompt,requested,{requireFullScene=false}={}){
 const images={},meta={};
 if(!prepared)return {images,meta,reused:[],missing:requested};
 if(prepared.mode!==config.gameType||prepared.family!==config.artFamily||prepared.prompt!==norm(prompt)||prepared.commerciallyApproved!==false||config.artFamily!=='retro'||!['runner','platformer'].includes(config.gameType))throw Error('Prepared art does not match the requested preview.');
 for(const raw of requested){
  const s=raw==='player_sheet'?'player':raw;
  // Atlas icons assembled into a preview cannot serve as a full landscape.
  // Keep the material/prop candidates, but require a qualified scene.
  if(requireFullScene&&s==='background_far')continue;
  if(neutral.has(s)&&!genericRewardAllowed(s,prompt))continue;
  const defaultProp=mayReuseDefaultProp(s,prompt);
  const explicitPickup=s==='collectible'&&prepared.meta?.[s]?.preparedExplicitPickup===true;
  if(!scenery.has(s)&&!neutral.has(s)&&!defaultProp&&!explicitPickup)continue;
  const im=prepared.preloadedImages?.[s],m=prepared.meta?.[s];
  if(!prepared.ready?.includes(s)||!im||m?.provider!=='catalog'||m.dropped||m.visualQuality?.status==='invalid'||m.frames)continue;
  if((im.naturalWidth||im.width)!==m.width||(im.naturalHeight||im.height)!==m.height||!(m.width>0&&m.height>0))continue;
  if(scenery.has(s)&&(m.medium!=='atlas-composite-preview'||m.family!=='retro'||m.view!=='side'||!m.sources?.length))continue;
  if(neutral.has(s)&&!(/^[a-f0-9]{64}$/.test(m.sourceSha256||'')))continue;
  if(explicitPickup){
   if(m.role!=='collectible'||m.family!=='retro'||m.view!=='neutral'||m.qualification!=='preview-candidate-not-commercially-approved'||m.sourceArchiveSha256!=='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b'||!Number.isInteger(m.atlasRow)||m.atlasRow<0||m.atlasRow>=1409404||!m.atlasSubject||!m.atlasCaption)continue;
  }else if(defaultProp&&!(m.defaultFunctionalProp===true&&m.role===s&&m.medium==='native-pixel-2d'&&/^[a-f0-9]{64}$/.test(m.sourceSha256||'')))continue;
  images[s]=im;meta[s]={...m,source:'catalog',previewSourceOnly:true};
 }
 // Keep the paired chest appearance, not an isolated mismatched state.
 if(neutral.has('loot_chest')&&!!images.loot_chest!==!!images.loot_chest_open){delete images.loot_chest;delete images.loot_chest_open;delete meta.loot_chest;delete meta.loot_chest_open;}
 return {images,meta,reused:Object.keys(images),missing:requested.filter(s=>!images[s==='player_sheet'?'player':s])};
}
export function targetedMotionSlots(mode,requested){
 return [...new Set(requested.map(s=>s==='player_sheet'?'player':s).filter(s=>s==='player'||(mode!=='runner'&&['enemy','boss'].includes(s))))];
}
