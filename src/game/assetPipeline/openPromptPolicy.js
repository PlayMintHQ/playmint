// An open prompt is data, never a choice of runtime genre or a new provider.
export function useSemanticDesigner({configured=false,libraryOnly=false,fixture=false,guardedPreview=false,prompt=''}={}){
 return configured&&!libraryOnly&&(!fixture||guardedPreview)&&!!String(prompt).trim();
}
export const isSemanticDesign=design=>design?.source==='gemini'&&!!design?.subjects;
const normalize=s=>String(s||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function exactCuratedPrompt(config,prompt,family,examples){
 return !!normalize(prompt)&&examples.some(e=>e.gameType===config.gameType&&(e.family||'retro')===family&&normalize(e.prompt)===normalize(prompt));
}
export function routeOpenPrompt(choice,{interactive=false,exactExample=false,aiEnabled=false,family}={}){
 if(!interactive||exactExample||!['native','expanded','offline-premium','modular'].includes(choice.route))return choice;
 return {route:aiEnabled?'hybrid':'unavailable',family};
}
export function preserveSemanticSubject(design,slot,fallback,guard=''){
 const actual=design?.subjects?.[slot];
 const base=isSemanticDesign(design)&&typeof actual==='string'&&actual.trim()?actual:fallback;
 return [base,guard].filter(Boolean).join('; ');
}

// The normal creator requires an explicit runtime mode. The Auto art option,
// if deliberately selected, may still infer the family from the description.
export function openCreationRoute({aiEnabled=false,family}={}){
 return {route:aiEnabled?'hybrid':'unavailable',family};
}
export function assertOpenCreationResult(result,{gameType,family,prompt}){
 if(result?.gameType!==gameType||result?.artFamily!==family||result?.sourcePrompt!==prompt){
  throw Object.assign(Error('Creation did not preserve the selected mode, style and description. No substitute game was launched.'),{kind:'asset-processing'});
 }
 return result;
}

// Keep a named bridge/ledge/structure rather than replacing it with a generic tile.
export function preserveTraversalStructure(design,material){
 const requested=design?.subjects?.platform;
 return (typeof requested==='string'&&requested.trim()?requested.trim():String(material||'world material'))+'; dedicated playable structure with a clear walkable lip, match world material '+String(material||'world material')+', no scenery crop';
}
