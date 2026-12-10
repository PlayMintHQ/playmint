import records from '../advanced/assets.json' with {type:'json'};
import {planCatalogReuse} from './universalCatalog.js';
import {bestLibraryCandidates} from './librarySearch.js';

// Roles are indexed independently. The stored SHA is the identity of the
// existing source bytes even when two historical packs share one PNG.
const sources=Object.entries(records).filter(([,r])=>r.sourcePack && r.slot!=='actor').map(([id,r])=>({
  id,source:r.sourcePack,subject:r.sourcePack,role:r.slot,style:'source',perspective:r.view,
  width:r.width,height:r.height,themes:[r.sourcePack],url:'/assets/advanced/'+r.file,
  label:r.sourcePack+' '+r.slot,tags:[r.sourcePack,r.slot],
  license:{id:r.license,commercialUse:r.license==='CC0-1.0',redistribution:true,reviewed:true},
  quality:{approved:r.qualification==='unified-preview'}
}));
const catalogBySubject=new Map();
for(const r of sources){
  if(!catalogBySubject.has(r.subject))catalogBySubject.set(r.subject,[]);
  catalogBySubject.get(r.subject).push(r);
}
export function sourceComponent(subject,role,view){
  const pool=catalogBySubject.get(subject)?.filter(r=>r.role===role && r.perspective===view) || [];
  const candidates=bestLibraryCandidates(pool,subject+' '+role);
  const request={slot:role,subject,role,style:'source',perspective:view,theme:subject};
  return planCatalogReuse(candidates,[request]).resolved[0]?.assetId;
}
export const sourceSettings={
  ruins:{label:'Verdant ruins',theme:'medieval',enemy:'skeleton',modes:['runner','platformer','shooter']},
  dungeon:{label:'Dungeon',theme:'lava',enemy:'skeleton',modes:['runner','platformer']},
  neoncity:{label:'Neon city',theme:'city',enemy:'robot',modes:['runner','platformer']},
  frostwood:{label:'Snowy forest',theme:'ice',enemy:'spider',modes:['runner','platformer']},
};
export const worldTheme=world=>sourceSettings[world]?.theme || world;
export const sourceWorldTerms={
  frostwood:/\b(?:snowy forest|snow forest|winter forest|frozen forest|foret enneigee|foret de glace|foret hivernale)\b/g,
  dungeon:/\b(?:dungeons?|donjons?|volcanic ruins|ruines volcaniques)\b/g,
  neoncity:/\b(?:cyberpunk cit(?:y|ies)|neon cit(?:y|ies)|futuristic cit(?:y|ies)|ville futuriste|ville cyberpunk)\b/g,
  ruins:/\b(?:verdant ruins|overgrown ruins|ancient ruins|ruins|ruines(?: antiques| verdoyantes)?)\b/g,
};
const material={japan:'japan',japanese:'japan',japonaises:'japan',japonais:'japan',ice:'ice',icy:'ice',frozen:'ice',glace:'ice',glacees:'ice',lava:'lava',volcanic:'lava',lave:'lava',volcaniques:'lava',
  forest:'forest',forestieres:'forest',ruins:'ruins',ruines:'ruins',orbital:'space',orbitales:'space'};
const materials=Object.keys(material).join('|');
const terrainPattern=new RegExp('\\b(?:('+materials+') (platforms?|terrain|floor|ground)|(?:des |les )?(plateformes?|sol|terrain) (?:de |en )?('+materials+'))\\b','g');
export function sourceRequest(text){
  let terrain=null,conflict=false;
  const withoutTerrain=text.replace(terrainPattern,(_,a,b,c,d)=>{
    const choice={world:material[a||d],slot:/platform|plateforme/.test(b||c)?'platform':'floor'};
    if(terrain && (terrain.world!==choice.world || terrain.slot!==choice.slot))conflict=true;
    terrain=choice;return ' ';
  });
  const settings=[];
  const scenery=[];
  let exit=null,exitConflict=false;
  let remainder=withoutTerrain.replace(/\b(?:pine trees?|pins|sapins)\b/g,()=>{if(!scenery.includes('pine tree'))scenery.push('pine tree');return ' ';});
  for(const [id,pattern] of [['stone gate',/\b(?:stone gate|porte de pierre)\b/g],['space airlock',/\b(?:space airlock|airlock|sas spatial)\b/g]]){
    remainder=remainder.replace(pattern,()=>{if(exit && exit!==id)exitConflict=true;exit=id;return ' ';});
  }
  for(const [id,pattern] of Object.entries(sourceWorldTerms)){
    remainder=remainder.replace(pattern,()=>{settings.push(id);return ' ';});
  }
  return {settings:[...new Set(settings)],remainder,terrain,conflict,scenery,exit,exitConflict};
}
