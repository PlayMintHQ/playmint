// A review-only completed game can be reused in the current page/session.
// No upload, localStorage, cross-user cache or unapproved public game.
const TTL=30*60*1000;
const entries=new Map();
let activeScope=null;
function scopeFor(scope){
 if(typeof scope!=='string'||!scope){entries.clear();activeScope=null;return false;}
 if(activeScope!==scope){entries.clear();activeScope=scope;}
 return true;
}
export function previewSessionKey(config,prompt,family,overrides){
 const sorted=Object.entries(overrides||{}).sort(([a],[b])=>a.localeCompare(b));
 return JSON.stringify([config.gameType,family,prompt,sorted]);
}
function cloneGame(game){
 const {preloadedImages,...plain}=game;
 return {...structuredClone(plain),preloadedImages:{...preloadedImages}};
}
export function readPreviewSession(scope,key,now=Date.now()){
 if(!scopeFor(scope))return null;
 const row=entries.get(key);
 if(!row||row.expires<=now){entries.delete(key);return null;}
 try{
  const result=cloneGame(row.game),a=result.assetMeta;
  a.originalCost=a.originalCost||a.cost;
  a.cost={estUsd:0,imageCalls:0,visionCalls:0,animationCalls:0,unknownCostCalls:0,calls:[]};
  a.slots=Object.fromEntries(Object.entries(a.slots||{}).map(([slot,meta])=>[slot,meta.source==='catalog'?meta:{...meta,source:'cache'}]));
  a.run={tier:'preview-session-cache',estUsd:0,reusedSlots:Object.keys(result.preloadedImages),generatedSlots:[]};
  a.assetPlan={...a.assetPlan,route:'preview-session-cache',pendingSlots:[]};
  return result;
 }catch{return null;}
}
export function savePreviewSession(scope,key,game,now=Date.now()){
 if(!scopeFor(scope)||game?.autoSaveExempt!==true||game?.assetMeta?.visualQuality?.coherence?.candidateOnly!==true||game.assetMeta.visualQuality.coherence.complete!==true||!game.preloadedImages)return false;
 try{
  entries.delete(key);entries.set(key,{game:cloneGame(game),expires:now+TTL});
  while(entries.size>3)entries.delete(entries.keys().next().value);
  return true;
 }catch{return false;}
}
export function clearPreviewSession(){entries.clear();activeScope=null;}
