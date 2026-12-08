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
