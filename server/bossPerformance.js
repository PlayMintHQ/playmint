import sharp from 'sharp';
import {Buffer} from 'node:buffer';

export const bossPhases=['idle','walk','prepare','attack','recover'];

export function performanceSchema(frames) {
  const count=frames.cols*frames.rows;
  const clip={type:'array',maxItems:8,items:{type:'integer',minimum:0,maximum:count-1}};
  const properties={
    name:{type:'string',description:'Concise in-world name, up to 48 characters.'},
    action:{type:'string',enum:['strike','charge','projectile']},
    usable:{type:'boolean',description:'False if these poses cannot convey movement and a readable attack.'},
    ...Object.fromEntries(bossPhases.map(key=>[key,{...clip,minItems:key==='idle'?1:key==='attack'||key==='walk'?3:2}]))
  };
  return {type:'object',properties,required:Object.keys(properties),additionalProperties:false};
}

export function checkedPerformance(value,frames){
  const count=frames.cols*frames.rows;
  const invalid=()=>Object.assign(Error('Gemini could not identify a complete, readable boss performance.'),{status:422});
  if(!value?.usable || typeof value.name!=='string' || !value.name.trim() || value.name.length>48 ||
    !['strike','charge','projectile'].includes(value.action))throw invalid();
  const clips={};
  for(const name of bossPhases){
    const sequence=value[name];
    if(!Array.isArray(sequence) || !sequence.length || sequence.length>8 ||
      !sequence.every(i=>Number.isInteger(i) && i>=0 && i<count))throw invalid();
    clips[name]=sequence;
  }
  if(new Set(clips.walk).size<3 || new Set(clips.prepare).size<2 || new Set(clips.attack).size<3 ||
    new Set(clips.recover).size<2 || !clips.attack.some(i=>!clips.prepare.includes(i)) ||
    !clips.recover.some(i=>!clips.attack.includes(i)))throw invalid();
  return {name:value.name.trim(),action:value.action,clips};
}

// Build a review-only contact sheet from the original PNG. The game keeps the
// Gemini pixels and plays the approved frame indices on the original texture.
export async function bossContactSheet(image,clips){
  const {frameWidth:w,frameHeight:h,cols}=image.frames;
  const bytes=Buffer.from(image.data,'base64');
  const indices=[...new Set(bossPhases.flatMap(k=>clips[k]))];
  const tiles=new Map(await Promise.all(indices.map(async i=>[i,await sharp(bytes).extract({
    left:(i%cols)*w,top:Math.floor(i/cols)*h,width:w,height:h
  }).png().toBuffer()])));
  const layers=bossPhases.flatMap((name,row)=>clips[name].map((i,col)=>({input:tiles.get(i),left:col*w,top:row*h})));
  return (await sharp({create:{width:w*Math.max(...bossPhases.map(k=>clips[k].length)),height:h*bossPhases.length,channels:4,background:'#343941'}})
    .composite(layers).png().toBuffer()).toString('base64');
}
