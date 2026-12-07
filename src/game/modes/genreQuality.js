// Permanent mode contract. Art metadata is not proof of playability or artistic QA.
export const GENRE_QUALITY_REV=1;
const common=['prompt-fidelity','single-art-family','camera-compatible-assets','readable-mobile-scale','authored-or-explicit-derived-animation','themed-audio','reachable-goals','no-unfair-spawns','library-first','no-silent-substitution'];
const contracts={
 runner:{view:'side',roles:['player'],slots:['background_far','floor','obstacle','collectible'],mechanics:['safe-start','mandatory-obstacles','independent-collectibles','progressive-pacing','jumpable-hazards-unless-explicitly-disabled','reachable-bonuses','endless-or-finishable']},
 'shooter-arena':{view:'topdown',roles:['player','enemy','enemy_chaser','enemy_ranged','boss'],slots:['floor','cover','projectile','collectible'],mechanics:['manual-fire','aim-assist','distinct-enemy-roles','weapon-specific-projectiles','reachable-cover','waves','boss','reward-drops']},
 'action-quest':{view:'side',roles:['player','enemy','enemy_chaser','enemy_ranged','boss'],slots:['background_far','floor','platform','obstacle','collectible','projectile'],mechanics:['reachable-route','jumpable-hazards','combat','loot','weapon-and-secondary-power','level-progression','boss','exit']},
 'rpg-lite':{view:'topdown',roles:['player','npc','enemy','boss'],slots:['floor','building','prop','relic'],mechanics:['exploration','interaction','quest-objective','combat','inventory','progression']},
 'football-lite':{view:'topdown',roles:['player','opponent','goalkeeper'],slots:['field','goal','ball'],mechanics:['movement','pass','shot','tackle','goal','score','match-end']},
 'fighting-arena':{view:'side',roles:['player','enemy'],slots:['floor','stage_prop','effect'],mechanics:['attack','block','dodge','hit-feedback','rounds','win-condition']},
 'racing-rush':{view:'topdown',roles:['vehicle','opponent'],slots:['road','barrier','obstacle','boost'],mechanics:['steering','acceleration','brake','track','opponents','checkpoint','finish']}
};
export function genreContract(mode){
 const id=({platformer:'action-quest',shooter:'shooter-arena',action_quest:'action-quest',shooter_arena:'shooter-arena',standard:'runner'})[mode]||mode;
 const c=Object.hasOwn(contracts,id)?contracts[id]:null;
 return c?{id,revision:GENRE_QUALITY_REV,view:c.view,roles:[...c.roles],slots:[...c.slots],mechanics:[...c.mechanics],common:[...common]}:null;
}
export function auditGenreAssets(config){
 const contract=genreContract(config?.gameType),family=config?.artFamily,slots=config?.assetMeta?.slots||{},images=config?.preloadedImages||{};
 if(!contract)return {revision:GENRE_QUALITY_REV,issues:['unregistered-mode'],releaseReady:false};
 const issues=[];
 for(const slot of [...contract.roles,...contract.slots]){
  const m=slots[slot],img=images[slot];
  if(!m||!img){issues.push('missing:'+slot);continue;}
  if(m.family&&family&&m.family!==family)issues.push('style:'+slot);
  if(contract.roles.includes(slot)){
   if(m.view&&m.view!==contract.view)issues.push('view:'+slot);
   const b=m.frames?.idleBox;
   if(!b||!(b.right>b.left&&b.bottom>b.top))issues.push('animation:'+slot);
   else if(family==='cinematic'&&Math.max(b.right-b.left,b.bottom-b.top)<64)issues.push('low-native-resolution:'+slot);
  }
  if(m.width&&m.height&&((img.naturalWidth||img.width)!==m.width||(img.naturalHeight||img.height)!==m.height))issues.push('geometry:'+slot);
 }
 return {revision:GENRE_QUALITY_REV,mode:contract.id,family,issues,mechanics:contract.mechanics,common:contract.common,metadataComplete:issues.length===0,runtimeVerified:false,artReview:'pending',releaseReady:false};
}
export function coherentArenaCast(config){
 const slots=config?.assetMeta?.slots||{},images=config?.preloadedImages||{};
 const roles=contracts['shooter-arena'].roles;
 const set=slots.player?.artSetId;
 if(!set)return false;
 return roles.every(role=>{
  const m=slots[role],im=images[role],f=m?.frames,b=f?.idleBox;
  if(!m||!im||m.artSetId!==set||m.family!==config.artFamily||m.view!=='topdown'||!b)return false;
  if(Math.max(b.right-b.left,b.bottom-b.top)<(config.artFamily==='retro'?16:64))return false;
  if(f.frameWidth*f.cols!==m.width||f.frameHeight*f.rows!==m.height||(im.naturalWidth||im.width)!==m.width||(im.naturalHeight||im.height)!==m.height)return false;
  const clip=f.clips?.fire||f.clips?.attack;
  return Array.isArray(clip)&&clip.length>=2&&clip.every(n=>Number.isInteger(n)&&n>=0&&n<f.cols*f.rows);
 });
}
export function attachGenreQuality(config){
 if(!config?.assetMeta||!config.preloadedImages)return config;
 if(config.assetMeta.modeReview==='cyber-arena'&&!coherentArenaCast(config))throw Error('Cyber arena cast is incomplete or inconsistent; no mixed visual substitution.');
 return {...config,assetMeta:{...config.assetMeta,genreQuality:auditGenreAssets(config)}};
}
// Geometry derived from actual jump and actor body, not the prompt's theme.
// A gap cannot be widened beyond the conservative ballistic reach.
export function runnerGapGeometry({speed,jump,gravity,bodyWidth,visualWidth=bodyWidth,tier=0}){
 const travel=2*Math.max(0,jump)/Math.max(1,gravity)*Math.max(0,speed);
 const max=Math.floor(travel*.82-Math.max(0,bodyWidth)-16);
 const min=Math.ceil(Math.max(70,visualWidth*1.25,bodyWidth*1.6));
 const target=Math.round(Math.max(min,96+Math.max(0,tier)*14));
 return {width:max>=min?Math.min(max,target):0,min,max,travel,reason:max>=min?null:'insufficient-jump-reach'};
}
// Find a reachable position rather than dropping the whole obstacle event.
// Guard callbacks own actual terrain checks; finish and spacing remain hard bounds.
export function runnerSpawnPosition({start,limit,step=24,last=-Infinity,spacing=0,allows=()=>true}){
 const from=Math.max(start,last+spacing);
 for(let x=from;x<=limit;x+=Math.max(1,step))if(allows(x))return x;
 return null;
}
