// Every prompt/correction re-queries every imported index. Index loads may be
// cached, query results may not. Raw archives not imported are not counted.
import {resolveFamily} from '../visualQuality/families.js';
import {analyzeUniversalPrompt} from './universalPrompt.js';
import {universalWorldSlots} from './universalWorldContract.js';
export const REUSE_TARGET={reuse:.90,gemini:.10};
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const words=s=>new Set(norm(s).split(' ').filter(x=>x.length>2));
const synonyms={village:['hut','cottage'],africain:['baobab','acacia','sahel'],african:['baobab','acacia','sahel'],monstres:['monster','creature'],monstre:['monster','creature'],rocher:['rock','stone'],rochers:['rock','stone'],caisse:['crate'],caisses:['crate'],tonneau:['barrel'],cristaux:['crystal','gem'],chevalier:['knight'],sorcier:['mage'],magicien:['mage'],foret:['forest'],neige:['snow','winter'],espace:['space'],musique:['music'],bruitages:['effect'],saut:['jump'],course:['run'],attaque:['attack']};
let indexPromise;
export async function loadLibrarySearchIndex(fetcher=globalThis.fetch){
 if(!indexPromise)indexPromise=fetcher('/assets/library-search-index.json',{cache:'force-cache'}).then(async r=>{if(!r.ok)throw Error('Library search index unavailable');const d=await r.json();if(d.version!==1||d.scope!=='imported-runtime-indexes-only'||!Array.isArray(d.sources)||!d.sources.length||d.sources.some(s=>!Array.isArray(s.records)))throw Error('Invalid library search index');return d;}).catch(e=>{indexPromise=null;throw e;});
 return indexPromise;
}
export function searchLibraryIndex(index,config,prompt){
 const family=resolveFamily(config.artFamilyChoice||config.artFamily,prompt);
 const semantic=analyzeUniversalPrompt(config,prompt);
 const terms=words(prompt);for(const w of [...terms])for(const alt of synonyms[w]||[])terms.add(alt);
 for(const s of semantic.recipe?.scenery||[])for(const w of words(s))terms.add(w);
 const required=universalWorldSlots(config.gameType,family);
 const sources=index.sources.map(s=>{
  let matches=0,compatibleStyle=0;const top=[];
  for(const r of s.records){
   const text=words([r.label,r.id,r.slot,r.kind,...(r.aliases||[]),...(r.keywords||[]),...(r.subjectTerms||[]),...(r.worlds||[]),...(r.themes||[])].join(' '));
   let score=0;for(const w of terms)if(text.has(w)||text.has(w.replace(/s$/,'')))score++;
   if(!score)continue;matches++;
   if(!r.family||r.family===family||r.family==='any')compatibleStyle++;
   top.push({id:r.id,label:r.label,score,family:r.family||null,slot:r.slot||null,referenceOnly:!!r.referenceOnly});
  }
  top.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  return {source:s.source,status:s.status,indexed:s.rows||s.records.length,metadataRecords:s.records.length,matches,compatibleStyle,candidates:top.slice(0,8)};
 });
 return {version:1,scope:index.scope,prompt:String(prompt),mode:config.gameType,family,required,sourceCount:sources.length,sources,rawArchivesFullyImported:false,qualityCertified:false};
}
export async function searchImportedLibraries(config,prompt,{onProgress,cancelToken,fetcher,load=loadLibrarySearchIndex,enabled=typeof window!=='undefined'}={}){
 if(!enabled)return null;
 if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
 const report=searchLibraryIndex(await load(fetcher),config,prompt);
 if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
 onProgress?.('[LIBRARY] '+report.sourceCount+' imported indexes searched for this request. Candidate matches still require compatibility checks.',72);
 return report;
}
export function assetReuseReport(config,search){
 const pending=new Set([...(config.assetMeta?.assetPlan?.pendingSlots||[]),...(config.assetMeta?.universalPrompt?.pending||[]).map(x=>x.slot)]);
 const slots=Object.entries(config.preloadedImages||{}).filter(([s,img])=>img&&config.assetMeta?.slots?.[s]&&!pending.has(s));
 let library=0,cache=0,gemini=0,other=0;
 for(const [s] of slots){const m=config.assetMeta.slots[s];if(m.originalLocalArt===true)other++;else if(m.source==='cache')cache++;else if(m.provider==='catalog'||m.source==='catalog')library++;else if(m.provider==='gemini')gemini++;else other++;}
 const total=slots.length;
 return {version:1,scope:'resolved visual slots, not API calls or total asset library',library,cache,gemini,other,total,reuseRate:total?(library+cache)/total:null,geminiRate:total?gemini/total:null,target:REUSE_TARGET,pending:[...pending],search};
}
export function stampLibrarySearch(config,search){
 if(!search||!config?.assetMeta)return config;
 return {...config,assetMeta:{...config.assetMeta,librarySearch:assetReuseReport(config,search)}};
}
