import {worldQualityProfile} from '../visualQuality/worldQuality.js';
export const CHEST_SLOTS=Object.freeze(['loot_chest','loot_chest_open']);
export function universalWorldSlots(mode,family){
 const p=worldQualityProfile(mode,family);if(!p)return [];
 return [...new Set([...p.environment,...Object.keys(p.roles),...p.items,
 ...(p.mode==='action-quest'||p.mode==='shooter-arena'?['enemy_chaser','enemy_ranged']:[]),
 ...(p.playable?CHEST_SLOTS:[])])];
}
export function planUniversalWorld({mode,family,prompt,matchingSlots={}}){
 const required=universalWorldSlots(mode,family);
 const reusable=required.filter(slot=>!!matchingSlots[slot]);
 const missing=required.filter(slot=>!matchingSlots[slot]);
 return {mode,family,prompt,required,reusable,missing,complete:required.length>0&&missing.length===0};
}
