import {exitDesigns,worldExits} from '../advanced/exitDesigns.js';
import {sourceSettings,sourceComponent} from './unifiedSourceLibrary.js';

// Compose the preserved Advanced cast with registered native environment and
// terrain components. A world request never chooses the hero or overwrites loot.
export function planLibraryFirst(brief,advanced){
  const world=brief.environment,side=brief.view==='side';
  const restored=sourceSettings[world];
  const slots={...advanced};
  if(restored?.components){
    // The setting owns its parallax stack. A painted canopy can supply its own middle distance.
    delete slots.background_mid;
    delete slots.background_near;
    Object.assign(slots,restored.components[brief.view]);
    if(brief.mode==='runner')slots.obstacle=slots.enemy;
    if(restored.questExit && brief.mode==='platformer')slots.exit_exit=restored.questExit;
  }else if(restored){
    const component=role=>{
      const id=sourceComponent(world,role,brief.view);
      if(!id)throw Error('Missing compatible '+role+' in '+world);
      return id;
    };
    if(side){
      slots.background_far=component('side_background');
      delete slots.background_mid;
      delete slots.background_near;
      if(world==='frostwood'){
        slots.background_mid='ice-mid';
        slots.background_near='ice-near';
        slots.floor='ice-floor';slots.platform='ice-ledge';
      }else{
        slots.floor=component('floor');slots.platform=component('platform');
      }
      slots.obstacle=brief.mode==='runner'?slots.enemy:component('obstacle');
    }else{
      slots.background_far=component('arena_floor');
      slots.cover=component('cover');slots.surround=component('surround');slots.rim=component('rim');
      slots.obstacle=slots.cover;
    }
  }
  if(brief.mode==='platformer' && worldExits[world])slots.exit_exit??=worldExits[world];
  if(brief.terrainOverride && side){
    const {slot,world:material}=brief.terrainOverride;
    slots[slot]=sourceSettings[material]?sourceComponent(material,slot,'side'):material+'-'+(slot==='platform'?'ledge':'floor');
    if(!slots[slot])throw Error('Missing compatible '+material+' '+slot);
  }
  if(side){
    for(const subject of brief.scenery || [])slots['scenery_'+subject.replaceAll(' ','_')]=sourceComponent(subject,'scenery','side');
    if(brief.exit)slots.exit_exit=exitDesigns[brief.exit]?.id;
  }
  return slots;
}
