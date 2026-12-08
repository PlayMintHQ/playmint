// Every prompt/correction re-queries every imported index. Index loads may be
// cached, query results may not. Raw archives not imported are not counted.
import {resolveFamily} from '../visualQuality/families.js';
import {assetOrigin} from './providerProvenance.js';
import {analyzeUniversalPrompt} from './universalPrompt.js';
import {universalWorldSlots} from './universalWorldContract.js';
export const REUSE_TARGET={reuse:.90,gemini:.10};
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const words=s=>new Set(norm(s).split(' ').filter(x=>x.length>2));
const synonyms={desert:['arid','sand','sandstone','dune','sahara'],ancient:['historic','antique','preindustrial'],sandstone:['stone','rock','sand'],night:['moonlight','nighttime','nocturnal'],nuit:['night','moonlight'],medieval:['historic','castle'],antique:['ancient','historic'],village:['hut','cottage'],africain:['baobab','acacia','sahel'],african:['baobab','acacia','sahel'],monstres:['monster','creature'],monstre:['monster','creature'],rocher:['rock','stone'],rochers:['rock','stone'],caisse:['crate'],caisses:['crate'],tonneau:['barrel'],cristaux:['crystal','gem'],chevalier:['knight'],sorcier:['mage'],magicien:['mage'],foret:['forest'],neige:['snow','winter'],espace:['space'],musique:['music'],bruitages:['effect'],saut:['jump'],course:['run'],attaque:['attack']};
// One relevance model for the global index and verified runtime candidates.
const stop=new Set(['the','and','with','from','into','through','dans','avec','des','les','une','pour','sur','this','that','game','pixel','art','sprite','collect','collects','collecting','ramasse','collecte','explores','explore','joue']);
const tokens=x=>[...words(x)].filter(w=>!stop.has(w));
const stem=w=>w.length>3&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;
const flatten=x=>Array.isArray(x)?x.flatMap(flatten):typeof x==='string'?[x]:[];
const expandedTerms=prompt=>new Set(tokens(prompt).flatMap(w=>[stem(w),...(synonyms[w]||[]).map(stem)]));
export function scoreLibraryRecord(record,prompt){
 const terms=expandedTerms(prompt);
 const subject=flatten([record.label,record.subject,record.name,record.id,record.aliases,record.subjectTerms]).join(' ');
 const context=flatten([record.keywords,record.worlds,record.themes,record.sourceMember,record.source?.member,record.caption,record.kind,record.slot,record.role]).join(' ');
 const primary=new Set(tokens(subject).map(stem)),secondary=new Set(tokens(context).map(stem));
 let score=0;for(const term of terms)score+=primary.has(term)?3:secondary.has(term)?1:0;
 return score;
}
// This is an ordering function, not a qualification function. Call only
// after role/style/view/animation/licence/integrity eligibility is checked.
export function bestLibraryCandidates(records,prompt,searchReport=null){
 const evidence=new Map();
 for(const source of searchReport?.sources||[]){
  if(!source.source.startsWith('contextual-variants/'))continue;
  for(const candidate of source.candidates||[]){
   if(candidate.referenceOnly||!candidate.id)continue;
   evidence.set(candidate.id,Math.max(evidence.get(candidate.id)||0,candidate.score||0));
  }
 }
 const scored=(records||[]).map(record=>({record,score:scoreLibraryRecord(record,prompt)+(evidence.get(record.id)||0)}));
 if(!scored.length)return [];
 const best=Math.max(...scored.map(x=>x.score));
 return scored.filter(x=>x.score===best).map(x=>x.record);
}
let indexPromise;
export async function loadLibrarySearchIndex(fetcher=globalThis.fetch){
 if(!indexPromise)indexPromise=fetcher('/assets/library-search-index.json',{cache:'force-cache'}).then(async r=>{if(!r.ok)throw Error('Library search index unavailable');const d=await r.json();if(d.version!==1||d.scope!=='imported-runtime-indexes-only'||!Array.isArray(d.sources)||!d.sources.length||d.sources.some(s=>!Array.isArray(s.records)))throw Error('Invalid library search index');return d;}).catch(e=>{indexPromise=null;throw e;});
 return indexPromise;
}
export function searchLibraryIndex(index,config,prompt){
 const family=resolveFamily(config.artFamilyChoice||config.artFamily,prompt);
 const semantic=analyzeUniversalPrompt(config,prompt);
 const query=[prompt,...(semantic.recipe?.scenery||[])].join(' ');
 const required=universalWorldSlots(config.gameType,family);
 const sources=index.sources.map(s=>{
  let matches=0,compatibleStyle=0;const top=[];
  for(const r of s.records){
   const score=scoreLibraryRecord(r,query);
   if(!score)continue;matches++;
   if(!r.family||r.family===family||r.family==='any')compatibleStyle++;
   top.push({id:r.id,label:r.label,score,family:r.family||null,slot:r.slot||null,referenceOnly:!!r.referenceOnly});
  }
  const styleOK=r=>!r.family||r.family===family||r.family==='any';
  top.sort((a,b)=>Number(styleOK(b))-Number(styleOK(a))||Number(a.referenceOnly)-Number(b.referenceOnly)||b.score-a.score||a.id.localeCompare(b.id));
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
 const sources={library:0,cache:0,gemini:0,cloudflare:0,pixellab:0,other:0};
 for(const [s] of slots)sources[assetOrigin(config.assetMeta.slots[s])]++;
 const {library,cache,gemini,cloudflare,pixellab,other}=sources,total=slots.length;
 return {version:1,scope:'resolved visual slots, not API calls or total asset library',library,cache,gemini,cloudflare,pixellab,other,total,reuseRate:total?(library+cache)/total:null,geminiRate:total?gemini/total:null,aiRate:total?(gemini+cloudflare+pixellab)/total:null,target:REUSE_TARGET,pending:[...pending],search};
}
export function stampLibrarySearch(config,search){
 if(!search||!config?.assetMeta)return config;
 return {...config,assetMeta:{...config.assetMeta,librarySearch:assetReuseReport(config,search)}};
}
