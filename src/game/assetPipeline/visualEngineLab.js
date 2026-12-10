export function makeDecodedAssetCache({maxBytes=32*1024*1024,maxEntries=96}={}){
 const entries=new Map();let used=0,hits=0,misses=0;
 const valid=(hash,w,h)=>/^[a-f0-9]{64}$/.test(hash||'')&&Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0;
 return {
  async resolve({hash,width,height},decode){
   if(!valid(hash,width,height))throw Error('Missing verified source identity');
   const key=hash+':'+width+'x'+height;
   if(entries.has(key)){const row=entries.get(key);entries.delete(key);entries.set(key,row);hits++;return row.image;}
   misses++;
   const image=await decode();
   if((image.naturalWidth||image.width)!==width||(image.naturalHeight||image.height)!==height)throw Error('Invalid decoded asset geometry');
   const bytes=width*height*4;
   if(bytes<=maxBytes&&maxEntries>0&&!entries.has(key)){
    while(entries.size&&(entries.size>=maxEntries||used+bytes>maxBytes)){const oldest=entries.keys().next().value;used-=entries.get(oldest).bytes;entries.delete(oldest);}
    entries.set(key,{image,bytes});used+=bytes;
   }
   return image;
  },
  stats:()=>({entries:entries.size,bytes:used,hits,misses}),
  clear:()=>{entries.clear();used=hits=misses=0;}
 };
}
