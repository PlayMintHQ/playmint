import { findGameMode } from '../modes/catalog.js';
import { specForGame } from './slotSpecs.js';
import { modeLootSlots } from '../visualQuality/worldQuality.js';
// Same spec used by actual generation and reuse. Future engines must declare
// their real renderer geometry instead of inheriting side-view defaults.
export function coherentSlotSpec(slot,mode,family){
 const base=specForGame(slot,mode);if(!base)return null;
 if(!['player','enemy','boss','player_sheet','platform','floor','obstacle'].includes(slot))return base;
 return {...base,post:{...base.post,outline:family==='retro'?base.post?.outline:false,...(['floor','platform'].includes(slot)?{tileable:'x'}:{})},...(slot==='floor'?{canvas:{width:256,height:256}}:slot==='platform'&&mode==='platformer'?{canvas:{width:256,height:96}}:slot==='obstacle'?{canvas:{width:192,height:192}}:{})};
}
export function runtimeReuseGeometry(mode,slot,family){
 const m=findGameMode(mode);if(!m?.playable)return null;
 if(['player','enemy','boss'].includes(slot))return JSON.stringify(['phaser-actor-atlas-v6',m.view,m.view==='side'?'feet':'center',slot]);
 const spec=coherentSlotSpec(slot,m.gameType,family);
 return spec?.canvas?JSON.stringify([slot==='background_far'?'phaser-scene-v5':'phaser-static-v4',runtimeNeutralSlot(mode,slot)?'neutral-icon':m.view,slot,spec.canvas,spec.post]):null;
}
export const runtimeNeutralSlot=(mode,slot)=>!!findGameMode(mode)?.playable&&(modeLootSlots(mode).includes(slot)||['loot_chest','loot_chest_open'].includes(slot));
export function runtimeRequiredStates(mode,slot){
 if(!['player','enemy','boss'].includes(slot))return undefined;
 if(mode==='runner'&&slot==='player')return ['idle','run','jump'];
 if(mode==='platformer')return ['idle','walk','run','attack','hurt',...(slot==='player'?['jump']:[])];
 // The source shooting animation uses the existing attack clip; never certify
 // firing for a target that needs it until that renderer explicitly maps it.
 if(mode==='shooter')return undefined;
 return undefined;
}
