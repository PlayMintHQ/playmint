import {availableWorlds,worldsForMode} from './creatorIntent.js';
import { interpretArt } from './brief.js';

const vocabulary=new Set(['space','forest','alien','spider','astronaut','knight','gem','coin','night']);
// Only a locally provisioned Gemma service may propose synonyms for words
// that the deterministic parser couldn't bind. Validate every span and keep
// the original prompt, selected mode and all other words.
export async function resolveArtBrief(prompt,mode) {
  const local=interpretArt(prompt,mode);
  // A mode or a mechanics-only prompt delegates the venue. Never discard an
  // unmatched setting, conflicting role or qualifier to bring up a game.
  if(local.missing.length===1 && local.missing[0].role==='environment' && local.missing[0].subject==='unspecified'){
    for(const id of worldsForMode(mode)){
      const composed=interpretArt(prompt+' in '+availableWorlds[id],mode);
      if(!composed.missing.length)return {...composed,prompt};
    }
  }
  if(!import.meta.env?.PLAYMINT_LOCAL_GEMMA || !local.missing.some(m=>m.role==='art-direction')) return local;
  try {
    const res=await fetch('/__local-art-brief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt}),signal:AbortSignal.timeout(6000)});
    if(!res.ok)return local;
    const {aliases}=await res.json();
    let words=prompt;
    for(const row of Array.isArray(aliases)?aliases.slice(0,8):[]) {
      if(typeof row.text!=='string'|| !/^[\p{L} -]{2,40}$/u.test(row.text)||!vocabulary.has(row.meaning))continue;
      if(!local.missing.find(m=>m.role==='art-direction')?.subject.split(' ').includes(row.text.toLowerCase()))continue;
      words=words.replace(new RegExp('(?<![\\p{L}])'+row.text+'(?![\\p{L}])','giu'),row.meaning);
    }
    const next=interpretArt(words,mode);
    return next.missing.length?local:{...next,prompt,interpretation:'local-gemma'};
  } catch {return local;}
}
