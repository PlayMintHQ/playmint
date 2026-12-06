// Universal selection policy. Mode is a required capability, not a storage partition.
export const MODES=['action-quest','runner','shooter-arena','rpg-lite','football-lite','fighting-arena','racing-rush'];
const aliases={platformer:'action-quest',shooter:'shooter-arena'};
export function selectAssets(records,need){
 if(!need||!MODES.includes(aliases[need.mode]||need.mode)||!need.role||!need.family||!need.view||!need.geometry)return [];
 const mode=aliases[need.mode]||need.mode;
 const states=need.states||[];
 return records.filter(a=>a.status==='preview-approved'&&a.license==='CC0-1.0'&&typeof a.evidence==='string'&&a.evidence.startsWith('https://')&&a.rightsReview==='pass'&&a.quality==='pass'&&a.roles?.includes(need.role)&&a.modes?.includes(mode)&&a.family===need.family&&a.geometry===need.geometry&&(a.view===need.view||(a.view==='neutral'&&a.neutralVerified===true))&&(!need.pack||a.pack===need.pack)&&(!need.theme||a.themes?.includes(need.theme))&&states.every(s=>a.states?.includes(s))).sort((a,b)=>a.id.localeCompare(b.id));
}
export function resolvePack(records,needs,anchor){
 const out={},missing=[];
 for(const n of needs){const choices=selectAssets(records,{...n,pack:anchor||n.pack});const a=choices.find(x=>!Object.values(out).some(y=>y.id===x.id))||(!n.distinct?choices[0]:undefined);if(a)out[n.slot]=a;else missing.push(n.slot);}
 return {assets:out,missing,complete:missing.length===0};
}
