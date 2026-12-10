// Isolated library-first pilot. No AI or network provider dependencies here.
const modes=new Set(['runner','platformer','shooter']);
const families=new Set(['retro','illustrated','cinematic']);
const norm=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function chooseLibraryRecipe({mode,family,prompt,recipes=[]}){
 if(!modes.has(mode)||!families.has(family)||!norm(prompt))return null;
 return recipes.find(r=>r.gameType===mode&&(r.family||'retro')===family&&norm(r.prompt)===norm(prompt))||null;
}
export function makeDecodedAssetCache({maxBytes=32*1024*1024,maxEntries=96}={}){
 const entries=new Map();let used=0,hits=0,misses=0;
 const valid=(hash,w,h)=>/^[a-f0-9]{64}$/.test(hash||'')&&Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0;
 return {
  async resolve({hash,width,height},decode){
   if(!valid(hash,width,height))throw Error('Missing verified source identity');
   const key=hash+':'+width+'x'+height;
   if(entries.has(key)){const row=entries.get(key);entries.delete(key);entries.set(key,row);hits++;return row.image;}
   misses++;
   const image=await decode();
   if((image.naturalWidth||image.width)!==width||(image.naturalHeight||image.height)!==height)throw Error('Invalid decoded asset geometry');
   const bytes=width*height*4;
   if(bytes<=maxBytes&&maxEntries>0&&!entries.has(key)){
    while(entries.size&&(entries.size>=maxEntries||used+bytes>maxBytes)){const oldest=entries.keys().next().value;used-=entries.get(oldest).bytes;entries.delete(oldest);}
    entries.set(key,{image,bytes});used+=bytes;
   }
   return image;
  },
  stats:()=>({entries:entries.size,bytes:used,hits,misses}),
  clear:()=>{entries.clear();used=hits=misses=0;}
 };
}
export const decodedLibraryCache=makeDecodedAssetCache();
export function assertLibraryLabGame(game,{mode,family,prompt}){
 const roles=mode==='runner'?['player']:['player','enemy','boss'];
 if(game?.gameType!==mode||game.artFamily!==family||game.sourcePrompt!==prompt||game.autoSaveExempt!==true||!game.catalogWorldPreview||!game.preloadedImages?.background_far||!game.preloadedImages?.floor)throw Error('Incomplete library game; no substitute launched.');
 for(const role of roles){
  const image=game.preloadedImages[role],f=game.assetMeta?.slots?.[role]?.frames;
  if(!image||!f||!Number.isSafeInteger(f.cols)||!Number.isSafeInteger(f.rows)||f.cols*f.rows<2||f.cols*f.frameWidth!==(image.naturalWidth||image.width)||f.rows*f.frameHeight!==(image.naturalHeight||image.height))throw Error('Missing compatible animation atlas: '+role);
 }
 if(game.assetMeta?.cost?.estUsd!==0||game.assetMeta.cost.imageCalls!==0||game.assetMeta.cost.visionCalls!==0)throw Error('Library-only cost contract violated.');
 return game;
}
export async function buildLibraryLabGame({config,prompt,family,recipes,loaders,overrides,onProgress,cancelToken}){
 const mode=config.gameType;
 const recipe=chooseLibraryRecipe({mode,family,prompt,recipes});
 if(!recipe)throw Object.assign(Error('No exact compatible library recipe for this description, mode and style. Description kept. No AI credits used; no substitute game launched.'),{kind:'library-unavailable'});
 const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};check();
 const load=recipe.composer?loaders.compose:recipe.world?loaders.expanded:family==='retro'?loaders.native:loaders.painted;
 if(typeof load!=='function')throw Error('Missing recipe loader');
 const before=decodedLibraryCache.stats();
 const game=await load({...config,artFamilyChoice:family},recipe.prompt,{overrides,onProgress,cancelToken});check();
 const exact={...game,quickStartWorld:null,sourcePrompt:prompt,autoSaveExempt:true};
 assertLibraryLabGame(exact,{mode,family,prompt});
 const after=decodedLibraryCache.stats();
 return {...exact,assetMeta:{...exact.assetMeta,visualEngineLab:{revision:1,route:recipe.composer?'component-composition':'exact-recipe',reviewOnly:true,recipe:recipe.label,decodedCacheHits:after.hits-before.hits,decodedCacheMisses:after.misses-before.misses}}};
}

// Ignore load events from an old scene or the generic Phaser preloader.
export function isMatchingLabReady(expected,detail){return typeof expected==='string'&&expected.length>0&&detail?.bootId===expected&&detail?.verified===true;}

// Recipes are optimizations, not an admission gate for a new prompt.
// Only an actual recipe miss opens the independent per-slot resolver.
export async function resolveLibraryFirstCreation({config,prompt,family,recipes=[],loadRecipe,resolveSlots,cancelToken}){
 const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});};check();
 const recipe=chooseLibraryRecipe({mode:config.gameType,family,prompt,recipes});
 const game=recipe?await loadRecipe(recipe):await resolveSlots();
 check();
 if(!game?.dynamicAssetUrls||game.gameType!==config.gameType||game.artFamily!==family||game.sourcePrompt!==prompt||!game.preloadedImages?.background_far||!game.preloadedImages?.player)throw Error('No complete matching world; no substitute launched.');
 return {...game,quickStartWorld:null,autoSaveExempt:true};
}
