// Optional, same-origin source library. Old audio sprite and tracks stay the fallback.
const ROOT='/assets/audio-library/';
const valid=r=>r?.license==='CC0-1.0'&&/^[a-f0-9]{24}\.(ogg|wav|mp3)$/.test(r.file)&&/^[a-f0-9]{64}$/.test(r.sha256)&&r.file.startsWith(r.sha256.slice(0,24)+'.')&&Number.isInteger(r.bytes)&&r.bytes>0&&r.bytes<=16*1024*1024;
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
export const audioContextFor=config=>(config?.catalogWorldPreview||config?.assetMeta?.assetPlan)?{family:config.artFamily||'retro',theme:config.themeKey||'default',mode:config.gameType,seed:config.layoutSeed||config.sourcePrompt||''}:null;
export function sourceAudioPool(records,context,kind,cue=''){
 if(!context)return [];
 const matches=(records||[]).filter(r=>valid(r)&&r.kind===kind&&(r.family===context.family||r.family==='any')&&(!r.themes?.length||r.themes.includes(context.theme))&&(!r.modes?.length||r.modes.includes(context.mode))&&(kind!=='effect'||r.cues?.includes(cue))&&(kind!=='music'||!/(?:title(?:[ _-]?screen)?|ending|credits)(?:[ _.-]|$)/i.test(r.member||'')));
 // Prefer the actual style, then the actual environment; never mix in another style.
 let pool=matches.filter(r=>r.family===context.family);if(!pool.length)pool=matches;
 const specific=pool.filter(r=>r.themes?.includes(context.theme));if(specific.length)pool=specific;
 return pool.sort((a,b)=>a.id.localeCompare(b.id));
}
export function selectSourceAudio(records,context,kind,cue='',iteration=0){
 const pool=sourceAudioPool(records,context,kind,cue);if(!pool.length)return null;
 const seed=kind==='music'?[context.family,context.theme,context.mode].join('|'):context.seed;
 return pool[(hash(seed+'|'+kind+'|'+cue)+Math.max(0,iteration))%pool.length];
}
export const sourceAudioUrl=r=>valid(r)?ROOT+r.file:null;
export async function loadSourceAudio(fetcher){
 try{const res=await fetcher(ROOT+'manifest.json',{cache:'force-cache'});if(!res.ok)return [];const data=await res.json();return data.version===1&&data.status==='source-candidate'&&Array.isArray(data.records)?data.records.filter(valid):[];}catch{return [];}
}
