import {sourceSettings} from '../assetPipeline/unifiedSourceLibrary.js';
import {regionalCityLabels} from './regionalCities.js';

export const availableWorlds={
  ...Object.fromEntries(Object.entries(sourceSettings).map(([id,world])=>[id,world.label])),
  forest:'Forest',ice:'Glacier',space:'Space',lava:'Volcanic world',...regionalCityLabels,rooftop:'Cyberpunk rooftop'
};

export const gameModeKeys={runner:'standard',platformer:'action_quest',shooter:'shooter_arena'};
const genres={
  shooter:/\b(?:shooter arena|arena shooter|top[- ]down shooter|twin[- ]stick shooter|shooter|jeu de tir(?: en arene)?|tir en arene)\b/g,
  platformer:/\b(?:action quest|platformer|jeu de (?:plates[- ]formes?|plateformes?)|quete d['’]action|quest)\b/g,
  runner:/\b(?:endless runner|runner (?:game|infini)|running game|auto[- ]runner|runner|sprint)\b/g
};
export function describedMode(text){
  const normalized=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return Object.entries(genres).find(([,pattern])=>normalized.search(pattern)>=0)?.[0];
}
export function withoutGenreWords(normalized){
  return Object.values(genres).reduce((rest,pattern)=>rest.replace(pattern,' '),normalized);
}
export function worldsForMode(mode){
  return Object.keys(availableWorlds).filter(id=>(id!=='rooftop' || mode==='shooter') &&
    (!sourceSettings[id] || sourceSettings[id].modes.includes(mode)));
}
// Only used when a fresh creation has no description. Each part goes through
// the same director, Hybrid Creator, persistent cache and gameplay as typed text.
export function starterIdea(mode,recent=[],random=Math.random){
  const compatible=worldsForMode(mode);
  const fresh=compatible.filter(id=>!recent.includes(id));
  const options=fresh.length?fresh:compatible;
  // Preserve the established first arena when the player supplies only its genre.
  const world=mode==='shooter' && !recent.length?'rooftop':options[Math.floor(random()*options.length)];
  const subject=availableWorlds[world];
  const item=random()<.5?'coins':'crystals';
  return {world,description:subject+' with '+item+(random()<.4?' at night':'')};
}
