// An RPG visual set is indivisible: cast, terrain, biome-specific props, and
// effects all belong to one art direction. Never synthesize a complete status
// from the partial V0.6 forest trial. No provider dispatch from this module.
export const HARMONY_ARTS=['illustrated','cinematic'];
export const REQUIRED_BIOME_PROPS={
 forest:['baobab','baobab2','acacia','acacia2','grass','grass2','rock','slate','hut','hut2','hut3','cottage','cabin','cabin2','gate','chest','collectible'],
 desert:['palm','palm2','cactus','cactus2','sandstone','sandstone2','sand','sand2','rock','termite','hut','hut2','hut3','pyramid','templeGate','chest','collectible']
};
const ROOT='/assets/rpg-harmony/';
const DIRECTIONS=['down','left','right','up'];
const CLIPS=['idle','walk','attack'];
const ACTORS=['hero','npc','enemy','boss'];
const FX=['attack','skill','heal','pickup'];
const sha=v=>/^[a-f0-9]{64}$/.test(v||'');
const dimension=v=>Number.isInteger(v)&&v>0&&v<=4096;
function imageOK(r,pack){
 return r?.art===pack.art&&r?.directionId===pack.directionId&&sha(r.sha256)&&dimension(r.width)&&dimension(r.height)&&typeof r.file==='string'&&/^[a-zA-Z0-9_-]+\.(png|webp)$/.test(r.file);
}
function actorOK(r,pack){
 if(!imageOK(r,pack)||r.view!=='topdown'||!r.frames)return false;
 const f=r.frames,b=f.idleBox;
 if(!dimension(f.frameWidth)||!dimension(f.frameHeight)||!dimension(f.cols)||!dimension(f.rows)||f.cols*f.frameWidth!==r.width||f.rows*f.frameHeight!==r.height||!b)return false;
 if(![b.left,b.top,b.right,b.bottom].every(Number.isInteger)||b.left<0||b.top<0||b.right>f.frameWidth||b.bottom>f.frameHeight||b.right<=b.left||b.bottom<=b.top)return false;
 const n=f.cols*f.rows,valid=i=>Number.isInteger(i)&&i>=0&&i<n;
 return valid(f.idleFrameIndex)&&DIRECTIONS.every(d=>CLIPS.every(k=>Array.isArray(f.directions?.[d]?.[k])&&f.directions[d][k].length>0&&f.directions[d][k].every(valid)));
}
export function validateHarmonyPack(pack,plan){
 const errors=[];
 if(!pack||!HARMONY_ARTS.includes(plan?.art))return ['Unsupported art'];
 if(pack.art!==plan.art||!/^[-a-z0-9]{4,80}$/.test(pack.directionId||'')||pack.version!==1||pack.status!=='candidate')errors.push('Invalid art direction or review status');
 if(!Array.isArray(pack.heroRoles)||!pack.heroRoles.includes(plan.role))errors.push('Hero role not covered');
 if(pack.bossKind!==plan.bossKind)errors.push('Boss subject not covered');
 if(pack.enemyName!==plan.enemy)errors.push('Enemy subject not covered');
 const actorHashes=[];
 for(const slot of ACTORS){const r=pack.actors?.[slot];if(!actorOK(r,pack))errors.push('Actor '+slot);else actorHashes.push(r.sha256);}
 if(new Set(actorHashes).size!==ACTORS.length)errors.push('Cast identities must use distinct files');
 for(const biome of new Set(plan.regions||[])){
  const required=REQUIRED_BIOME_PROPS[biome],b=pack.biomes?.[biome];
  if(!required||!b){errors.push('Biome '+biome);continue;}
  if(!imageOK(b.ground,pack)||b.ground.view!=='topdown'||b.ground.tileable!==true)errors.push('Ground '+biome);
  if(!Array.isArray(b.palette)||b.palette.length!==7||b.palette.some(c=>!/^#[a-fA-F0-9]{6}$/.test(c)))errors.push('Palette '+biome);
  for(const slot of required){const r=b.props?.[slot];if(!imageOK(r,pack)||!['topdown','neutral','three-quarter'].includes(r.view))errors.push('Prop '+biome+':'+slot);}
 }
 for(const slot of FX){const r=pack.fx?.[slot];if(!imageOK(r,pack)||r.view!=='neutral')errors.push('FX '+slot);}
 return errors;
}
export function selectHarmonyPack(index,plan){
 if(index?.version!==1||!Array.isArray(index.packs))return null;
 return index.packs.find(p=>validateHarmonyPack(p,plan).length===0)||null;
}
export async function loadRpgHarmony(plan,fetcher=globalThis.fetch){
 if(!HARMONY_ARTS.includes(plan.art))return {status:'not-requested'};
 try{
  const response=await fetcher(ROOT+'index.json');if(!response.ok)return {status:'missing-pack'};
  const index=await response.json(),pack=selectHarmonyPack(index,plan);
  if(!pack)return {status:'missing-complete-pack'};
  const assets=new Map();
  const load=async r=>{
   if(!assets.has(r.file+':'+r.sha256)){
    assets.set(r.file+':'+r.sha256,(async()=>{
     const res=await fetcher(ROOT+r.file);if(!res.ok)throw Error('Missing asset '+r.file);
     const bytes=await res.arrayBuffer();if(bytes.byteLength>8*1024*1024)throw Error('Asset too large');
     const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
     if(h!==r.sha256)throw Error('Hash mismatch '+r.file);
     const url=URL.createObjectURL(new Blob([bytes],{type:r.file.endsWith('.png')?'image/png':'image/webp'}));
     try{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth!==r.width||image.naturalHeight!==r.height)throw Error('Dimension mismatch '+r.file);return image;}finally{URL.revokeObjectURL(url);}
    })());
   }
   const image=await assets.get(r.file+':'+r.sha256);
   return {image,rec:r,qualification:'harmony-candidate-'+pack.art};
  };
  const actors={},props={},grounds={},palettes={},report=[];
  const put=async(group,slot,r)=>{group[slot]=await load(r);report.push({slot,id:r.file,qualification:'same-art-direction-candidate'});};
  const jobs=ACTORS.map(slot=>put(actors,slot,pack.actors[slot]));
  for(const biome of new Set(plan.regions)){
   const b=pack.biomes[biome];palettes[biome]=b.palette;
   jobs.push(put(grounds,biome,b.ground));
   for(const slot of REQUIRED_BIOME_PROPS[biome])jobs.push(put(props,biome+':'+slot,b.props[slot]));
  }
  for(const slot of FX)jobs.push(put(props,'fx:'+slot,pack.fx[slot]));
  await Promise.all(jobs);
  return {status:'complete-candidate',directionId:pack.directionId,actors,props,grounds,palettes,report};
 }catch(e){return {status:'pack-rejected',reason:e.message};}
}
export function rpgBiomeProp(library,biome,slot){
 return library.harmony?library.props[biome+':'+slot]:library.props[slot];
}
