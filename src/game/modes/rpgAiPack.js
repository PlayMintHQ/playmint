// One-time paid trial assets. No provider request on play.
// Source: four authorized FLUX staging generations on 2026-12-09; three
// recovered packs. Do not treat the incomplete Dark pack as available.
const ROOT='/assets/rpg-ai-trial/';
const STYLES=new Set(['retro','illustrated','cinematic']);
const ALIASES={
 baobab2:['baobab','acacia2'],acacia2:['acacia','baobab'],grass2:['grass','grass2'],grass:['grass','grass2'],
 slate:['slate','rock','rock2'],rock2:['rock2','rock','slate'],
 hut2:['hut','cottage'],hut3:['hut','cottage'],cottage:['cottage','hut'],cottage2:['cottage','hut'],cabin:['cottage','hut'],cabin2:['cottage','hut']
};
export function aiForestProp(library,slot){
 const bank=library.aiProps||{};
 return bank[slot]||(ALIASES[slot]||[]).map(k=>bank[k]).find(Boolean)||null;
}
export async function loadRpgAiPack(art){
 if(!STYLES.has(art))return null;
 const mr=await fetch(ROOT+'manifest.json');if(!mr.ok)throw Error('AI pack manifest unavailable');
 const manifest=await mr.json(),pack=manifest.packs?.[art];
 if(!pack||pack.file!==art+'.webp'||!/^([a-f0-9]{64})$/.test(pack.sha256||''))throw Error('Invalid pack');
 const r=await fetch(ROOT+pack.file);if(!r.ok)throw Error('AI pack unavailable');
 const bytes=await r.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==pack.sha256||bytes.byteLength!==pack.size)throw Error('AI pack checksum mismatch');
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
 try{
  const atlas=new Image();atlas.src=url;await atlas.decode();
  if(atlas.naturalWidth!==pack.width||atlas.naturalHeight!==pack.height)throw Error('Invalid pack dimensions');
  const props={};
  for(const [slot,rect] of Object.entries(pack.slots||{})){
   const {x,y,width,height}=rect;
   if(!/^[a-zA-Z0-9]+$/.test(slot)||![x,y,width,height].every(Number.isInteger)||x<0||y<0||width<1||height<1||x+width>pack.width||y+height>pack.height)continue;
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(atlas,x,y,width,height,0,0,width,height);
   const p=c.getImageData(0,0,width,height).data;let opaque=0,clear=0;
   for(let i=3;i<p.length;i+=4){if(p[i]>160)opaque++;if(p[i]<20)clear++;}
   // Accept only silhouettes with actual keyed background removal.
   if(opaque<width*height*.08||clear<width*height*.04)continue;
   props[slot]={image:canvas,rec:{id:'rpg-ai-'+art+'-'+slot,sha256:pack.sha256,width,height},qualification:'ai-generated-preview-decoration'};
  }
  if(!Object.keys(props).length)throw Error('No usable AI silhouettes');
  return props;
 }finally{URL.revokeObjectURL(url);}
}
