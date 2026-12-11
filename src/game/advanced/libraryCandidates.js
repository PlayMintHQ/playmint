import {paintedFamily,paintedSlots} from './artFamilies.js';
import {acceptsLibraryArt} from './artContract.js';
import {resolveArtSlots} from './library.js';
import {framesFor} from './actorLibrary.js';
import records from './assets.json' with {type:'json'};

export function candidateSlots(brief) {
  if(paintedFamily(brief.artFamily))return Object.fromEntries(Object.keys(paintedSlots(brief.mode,brief.artFamily)).map(role=>[role,null]));
  let ids;
  try{ids=resolveArtSlots(brief);}catch{
    // Incompatible source packs cannot supply a different projection. Keep common, role-bound art.
    ids=resolveArtSlots({...brief,environment:null,terrainOverride:null,exit:null,scenery:[]});
  }
  const slots={};
  for(const [slot,id] of Object.entries(ids)){
    const record=records[id];
    slots[slot]=record && acceptsLibraryArt(slot,record,framesFor(id),brief.mode)?id:null;
  }
  if(brief.missing.some(m=>m.role==='environment') || !brief.environment){
    for(const slot of [...brief.layers,...brief.terrain,'obstacle'])slots[slot]=null;
    // Unspecified actors in a novel world need casting by the art director.
    if(!brief.environment){
      for(const role of ['player','enemy'])if(!brief.namedCast?.[role])slots[role]=null;
    }
  }
  for(const {role} of brief.missing){
    if(['player','enemy','collectible'].includes(role))slots[role]=null;
    if(role==='terrain')for(const s of brief.terrain)slots[s]=null;
  }
  if(brief.mode!=='runner' && (brief.missing.some(m=>m.role==='boss') || /\b(?:boss|guardian|gardien)\b/i.test(brief.prompt) && brief.missing.length))slots.boss??=null;
  return slots;
}
