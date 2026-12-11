import {validateNativeActor} from '../assetPipeline/nativeAnimationLibrary.js';
import records from './assets.json' with {type:'json'};
import { enemySheetId, enemyTerms } from './enemyCatalog.js';

export const actorTerms = {
  ...enemyTerms,
  traveler:/\b(?:travel(?:l)?ers?|voyageurs?|voyageuses?)\b/g,
  astronaut:/\b(?:astronauts?|astronautes?|cosmonautes?|cosmonauts?)\b/g,
  ranger:/\b(?:rangers?|rodeurs?)\b/g,
  knight:/\b(?:knights?|chevaliers?|chevalieres?)\b/g,
};
const castFrames={
  cols:6,rows:4,frameWidth:48,frameHeight:48,runFrameCount:6,idleFrameIndex:6,jumpFrameIndex:10,
  clips:{run:[0,1,2,3,4,5],idle:[6,7,8],jump:[9,10,11],attack:[12,13,14,15],walk:[16,17,18,19],hurt:[20,21]}
};
const robotFrames={...castFrames,frameWidth:64,frameHeight:64};
const cast48=new Set(['astronaut','alien','spider','traveler','kilnbeast','ninja']);

export function framesFor(id){
  const entry=records[id];
  if(!entry)return null;
  if(entry.frames)return entry.slot==='actor'?validateNativeActor(id,entry,entry.frames):entry.frames;
  if(entry.poseSet==='biped64')return robotFrames;
  return cast48.has(id.split('-')[0])?castFrames:null;
}

export function actorSheetId(species,view,world,role){
  if(world==='amethyst' && view==='side' && (species==='knight' || species==='spider'))return species+'-amethyst-side';
  if(species==='ninja' && world==='japan' && role==='enemy')return 'ninja-rival-'+view;
  if(species==='cyborg' && role==='player')return 'cyborg-scout-'+view;
  if(view==='top' && world==='rooftop' && species==='robot' && role==='player')return 'rooftop-player';
  if(species==='drone' || species==='tank')return view==='top' && world==='rooftop'?'rooftop-'+species:null;
  if(!Object.hasOwn(actorTerms,species))return null;
  const id=enemySheetId(species,view,world) || species+'-'+view;
  return Object.hasOwn(records,id) && framesFor(id) ? id : null;
}

export function sceneWorld(config){
  if(config.assetMeta?.artSet==='cyber-rooftop-v1' || config.quickStartWorld==='cyber-rooftop')return 'rooftop';
  return config.assetMeta?.advancedWorld?.brief?.environment || config.themeKey;
}
