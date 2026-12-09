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

// A single semantic design is created before any library/cache fast path.
// It stays on the ephemeral admission object, never on a saved game config.
export async function prepareCreationDesign({admission,config,prompt,family,design,resetUsage,readUsage,cancelToken,onProgress}){
 const check=()=>{if(cancelToken?.cancelled)throw Object.assign(Error('Creation cancelled'),{cancelled:true});};
 check();
 if(!admission||typeof admission!=='object')throw Error('Missing creation session');
 resetUsage();
 onProgress?.('[DESIGN] Understanding the game description with AI before checking artwork.',72);
 const result=await design({admission,userPrompt:prompt,gameType:config.gameType,artFamily:family,themeKey:config.themeKey,assetDesignDirections:config.assetDesignDirections,strict:true});
 check();
 if(!isSemanticDesign(result))throw Object.assign(Error('AI interpretation did not return a usable game design. Your description has been kept.'),{kind:'bad-output'});
 const cost=readUsage();
 const call=cost?.calls?.find(c=>c.label==='design'&&!c.failed&&c.kind==='vision');
 admission.creationDesign={prompt,gameType:config.gameType,family,design:structuredClone(result)};
 return {cost,provider:call?.upstreamProvider||null,model:call?.model||null};
}
export function readCreationDesign(admission,{userPrompt,gameType,artFamily}){
 const entry=admission?.creationDesign;
 return entry&&entry.prompt===userPrompt&&entry.gameType===gameType&&entry.family===artFamily&&isSemanticDesign(entry.design)?structuredClone(entry.design):null;
}
export function includeCreationDesignCost(game,interpretation){
 if(!interpretation)return game;
 const a=game.assetMeta||{},before=interpretation.cost||{},after=a.cost||{};
 const fields=['estUsd','imageCalls','visionCalls','animationCalls','unknownCostCalls','imageFailures','visionFailures','promptTokens','outputTokens','thoughtsTokens'];
 const cost=Object.fromEntries(fields.map(k=>[k,(before[k]||0)+(after[k]||0)]));
 cost.estUsd=Math.round(cost.estUsd*1000000)/1000000;
 cost.calls=[...(before.calls||[]),...(after.calls||[])];
 return {...game,assetMeta:{...a,cost,creationDesign:{source:'semantic-ai',provider:interpretation.provider,model:interpretation.model},...(a.run?{run:{...a.run,estUsd:cost.estUsd}}:{})}};
}

// Only active runtime subjects are mandatory for the strict creator. A Runner
// does not spawn enemy characters or fire projectiles; requiring them can reject
// a perfectly usable semantic design. Never fill missing active subjects with
// generic artwork or turn an incomplete response into a successful AI verdict.
export function requiredDesignerSubjects(mode){
 return mode==='runner'?['background_far','floor','platform','player','obstacle']:mode==='shooter'?['background_far','floor','player','enemy','obstacle','projectile']:['background_far','floor','platform','player','enemy','obstacle','projectile'];
}
export function missingDesignerSubjects(result,mode){
 return requiredDesignerSubjects(mode).filter(k=>typeof result?.[k]!=='string'||!result[k].trim());
}
