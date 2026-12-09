// Progress is a completed-stage indicator, never a duration estimate.
// Before actual artwork dispatch, cache candidates and gameplay config
// callbacks cannot announce completion of an unvalidated art pack.
export function creationProgressStep(state,text,value){
 const phase=text?.startsWith('[ARTWORK] Starting new artwork')?'artwork':state.phase;
 if(state.phase==='ready')return state;
 if(!Number.isFinite(value))return {...state,phase};
 const cap=phase==='artwork'?94:74;
 return {phase,percent:Math.max(state.percent,Math.min(cap,Math.max(0,Math.floor(value))))};
}
