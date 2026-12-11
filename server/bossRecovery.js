import sharp from 'sharp';
import {Buffer} from 'node:buffer';
import {ART_REVIEW_SCHEMA} from './artSchemas.js';
import {ARENA_CAMERA_DESCRIPTION,isThreeQuarter} from '../src/game/advanced/arenaPerspective.js';
export const SAFE_BOSS_SHEET='Keep every entire character and weapon inside its own equal-size cell, including extended attack poses. Use at least 18 percent transparent padding on every edge of every cell. Make the boss smaller if needed. No overlapping cells, clipped limbs, grids or dividers. Keep the same silhouette and scale across poses.';
export function staticBossSpec(job){
  const size=['illustrated','cinematic'].includes(job.artFamily)?224:192;
  return {slot:'boss',view:job.mode==='shooter'?'top':'side',width:size,height:size,cutout:true,
    layout:'ONE complete isolated standing boss, not a spritesheet or collage. Full body and weapon in a single square, generous transparent margins (at least 15 percent on each edge). Facing right, stable stance, readable silhouette. '+(isThreeQuarter(job)?ARENA_CAMERA_DESCRIPTION:job.mode==='shooter'?'Directly overhead, facing right.':'Side view, feet visible, facing right.')};
}
const properties={...ART_REVIEW_SCHEMA.properties,
  name:{type:'string',description:'Concise in-world boss name, at most 48 characters.'},
  action:{type:'string',enum:['strike','charge','projectile'],description:'Compatible engine attack matching the boss brief. Preserve explicit requested attack.'}};
export const STATIC_BOSS_REVIEW={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
export function staticBossEncounter(value){
  if(!value || !['subject','style','view','usable','motion'].every(k=>value[k]===true) ||
    !['strike','charge','projectile'].includes(value.action) || typeof value.name!=='string' ||
    !value.name.trim() || value.name.trim().length>48)return null;
  return {name:value.name.trim(),action:value.action};
}
export async function assertStaticBossMargin(image){
  const {data,info}=await sharp(Buffer.from(image.data,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const edge=Math.max(2,Math.floor(Math.min(info.width,info.height)*.04));
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
    if(x>=edge && x<info.width-edge && y>=edge && y<info.height-edge)continue;
    if(data[(y*info.width+x)*4+3]>64)throw Object.assign(Error('Simplified boss has clipped or insufficiently padded edges.'),{status:422});
  }
  return image;
}
