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

// A generated grid may cross a nominal cell edge by a few pixels. Find a
// transparent gutter between poses, then describe original source rectangles.
// No pixels in the Gemini sheet are changed.
export async function bossAtlasRects(image){
  const {cols,rows,frameWidth:w,frameHeight:h}=image.frames;
  const {data,info}=await sharp(Buffer.from(image.data,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.width!==w*cols || info.height!==h*rows)return null;
  const opaque=(x,y)=>data[(y*info.width+x)*4+3]>3;
  function boundaries(count,size,clear){
    const cuts=[0];
    for(let i=1;i<count;i++){
      const expected=i*size,limit=Math.floor(size/4);
      let cut;
      for(let d=0;d<=limit && cut===undefined;d++){
        for(const candidate of [expected-d,expected+d]){
          if(clear(candidate-1) && clear(candidate)){cut=candidate;break;}
        }
      }
      if(cut===undefined)return null;
      cuts.push(cut);
    }
    return [...cuts,count*size];
  }
  const ys=boundaries(rows,h,y=>{
    for(let x=0;x<info.width;x++)if(opaque(x,y))return false;
    return true;
  });
  if(!ys)return null;
  let changed=ys.some((v,i)=>v!==i*h);
  const rects=[];
  for(let row=0;row<rows;row++){
    const xs=boundaries(cols,w,x=>{
      for(let y=ys[row];y<ys[row+1];y++)if(opaque(x,y))return false;
      return true;
    });
    if(!xs)return null;
    changed ||= xs.some((v,i)=>v!==i*w);
    for(let col=0;col<cols;col++){
      let left=xs[col+1],right=-1,top=ys[row+1],bottom=-1;
      for(let y=ys[row];y<ys[row+1];y++)for(let x=xs[col];x<xs[col+1];x++){
        if(opaque(x,y)){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
      }
      const width=right-left+1,height=bottom-top+1;
      if(width<1 || height<1 || width>w || height>h)return null;
      rects.push({left,top,width,height,offsetX:Math.max(0,Math.min(w-width,left-col*w)),
        offsetY:Math.max(0,Math.min(h-height,top-row*h))});
    }
  }
  return changed?rects:null;
}

// Build a review-only contact sheet from the original PNG. The game keeps the
// Gemini pixels and plays the approved frame indices on the original texture.
export async function bossContactSheet(image,clips){
  const bytes=Buffer.from(image.data,'base64');
  return contactSheet(bytes,image.frames,bossPhases.map(name=>clips[name]));
}

// Give the animator the same aligned cells, scale and neutral background the
// independent reviewer will see. The original, transparent master is preserved.
export async function bossPoseBoard(image){
  const {cols,rows}=image.frames;
  const order=Array.from({length:rows},(_,row)=>Array.from({length:cols},(_,col)=>row*cols+col));
  return contactSheet(Buffer.from(image.data,'base64'),image.frames,order);
}

async function contactSheet(bytes,frames,sequences){
  const {frameWidth:w,frameHeight:h,cols}=frames;
  const indices=[...new Set(sequences.flat())];
  const tiles=new Map(await Promise.all(indices.map(async i=>{
    const rect=frames.rects?.[i] || {left:i%cols*w,top:Math.floor(i/cols)*h,width:w,height:h,offsetX:0,offsetY:0};
    const {left,top,width,height,offsetX,offsetY}=rect;
    return [i,{input:await sharp(bytes).extract({left,top,width,height}).png().toBuffer(),offsetX,offsetY}];
  })));
  const layers=sequences.flatMap((seq,row)=>seq.map((i,col)=>{
    const t=tiles.get(i);return {input:t.input,left:col*w+t.offsetX,top:row*h+t.offsetY};
  }));
  return (await sharp({create:{width:w*Math.max(...sequences.map(seq=>seq.length)),height:h*sequences.length,channels:4,background:'#56616e'}})
    .composite(layers).png().toBuffer()).toString('base64');
}
