import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';

export const digest=value=>createHash('sha256').update(value).digest('hex');
const bad=reason=>Object.assign(Error('Artwork failed quality control: '+reason+'.'),{status:422});
// Chroma mattes can leave dark, antialiased rulings in animation sheets. Only
// strip matte-coloured pixels along lines spanning most of the sheet.
function clearSheetGuides(raw,width,height,chroma) {
  const rows=new Uint32Array(height),cols=new Uint32Array(width);
  const keyed=i=>{
    const r=raw[i],g=raw[i+1],b=raw[i+2];
    return raw[i+3]>0 && (chroma==='green'?g>45 && Math.max(r,b)<g*.4:
      Math.min(r,b)>45 && g<Math.min(r,b)*.4 && Math.max(r,b)<Math.min(r,b)*1.5);
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(keyed((y*width+x)*4)){rows[y]++;cols[x]++;}
  }
  const adjacent=(counts,i,threshold)=>counts[i]>threshold || counts[i-1]>threshold || counts[i+1]>threshold;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if((adjacent(rows,y,width*.60) || adjacent(cols,x,height*.60)) && keyed(i))raw.fill(0,i,i+4);
  }
}
export async function optimizeArt(input,spec) {
  const bytes=Buffer.isBuffer(input)?input:Buffer.from(input,'base64');
  if(bytes.length<20 || bytes.length>5_000_000)throw bad('file size');
  const source=sharp(bytes,{limitInputPixels:10_000_000,failOn:'error'});
  const info=await source.metadata();
  if(!['png','webp','jpeg'].includes(info.format) || (info.pages || 1)!==1 ||
    info.width<spec.width*0.65 || info.height<spec.height*0.65)throw bad('format or native resolution');
  // FLUX and Gemini can return a square for a wide scene. Crop scenery only.
  if(spec.frames && Math.abs(info.width/info.height-spec.width/spec.height)>0.08)throw bad('sprite grid aspect ratio');
  const {width,height}=spec;
  const raw=await source.resize(width,height,{fit:spec.frames?'fill':spec.cutout?'contain':'cover',background:'#00000000',kernel:['illustrated','cinematic'].includes(spec.artFamily)?'lanczos3':'nearest'}).toColourspace('srgb').ensureAlpha().raw().toBuffer();
  if(spec.cutout){
    for(let i=0;i<raw.length;i+=4){
      const r=raw[i],g=raw[i+1],b=raw[i+2];
      const matte=spec.chroma==='green'?g>=120 && g>r+55 && g>b+55:r>=140 && b>=140 && r>g+55 && b>g+55;
      if(matte)raw.fill(0,i,i+4);
    }
    if(spec.frames)clearSheetGuides(raw,width,height,spec.chroma);
  }
  const colors=new Set();
  for(let i=0;i<raw.length;i+=4){
    if(raw[i+3]>64)colors.add((raw[i]>>3)*1024+(raw[i+1]>>3)*32+(raw[i+2]>>3));
  }
  if(colors.size<5)throw bad('blank or insufficient contrast');
  const f=spec.frames || {cols:1,rows:1,frameWidth:width,frameHeight:height};
  const hashes=new Set();
  for(let y=0;y<f.rows;y++)for(let x=0;x<f.cols;x++){
    let filled=0;const hash=createHash('sha256');
    for(let row=0;row<f.frameHeight;row++){
      const at=((y*f.frameHeight+row)*width+x*f.frameWidth)*4;
      const line=raw.subarray(at,at+f.frameWidth*4);hash.update(line);
      for(let i=3;i<line.length;i+=4)if(line[i]>64)filled++;
    }
    const ratio=filled/(f.frameHeight*f.frameWidth);
    if(ratio<0.015 || (spec.cutout && ratio>.98) || (!spec.cutout && ratio<.85))throw bad('coverage or background removal');
    hashes.add(hash.digest('hex'));
    if(x===f.cols-1 && y===0 && spec.frames && hashes.size<4)throw bad('repeated walking poses');
  }
  const png=await sharp(raw,{raw:{width,height,channels:4}}).png({compressionLevel:9}).toBuffer();
  if(png.length>2_500_000)throw bad('optimized file size');
  return {data:png.toString('base64'),width,height,hash:digest(png),...(spec.frames?{frames:spec.frames}:{})};
}


// Enlarge small final pixel textures for inspection without blurring their edges.
// The optimized PNG remains the actual playable asset.
export async function pixelReviewProof(asset){
  const scale=Math.max(1,Math.floor(256/Math.max(asset.width,asset.height)));
  if(scale===1)return asset.data;
  return (await sharp(Buffer.from(asset.data,'base64')).resize(asset.width*scale,asset.height*scale,{kernel:'nearest'}).png().toBuffer()).toString('base64');
}
