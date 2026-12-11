// Development fixture. It has no provider credentials, HTTP transport or app import path.
import sharp from 'sharp';
import {Buffer} from 'node:buffer';
import {createArtBroker} from '../server/artBroker.js';
import {createInterface} from 'node:readline';
import process from 'node:process';

export async function testImage(spec,repeat=false){
  const frames=spec.frames || {cols:1,rows:1,frameWidth:spec.width,frameHeight:spec.height};
  const {width,height}=spec;
  const pixels=Buffer.alloc(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=4*(y*width+x),cx=x%frames.frameWidth,cy=y%frames.frameHeight;
    const frame=repeat?0:Math.floor(x/frames.frameWidth)+Math.floor(y/frames.frameHeight)*frames.cols;
    if(spec.cutout && (cx<frames.frameWidth*.18 || cx>frames.frameWidth*.82 || cy<frames.frameHeight*.12 || cy>frames.frameHeight*.9))continue;
    pixels[i]=40+((cx>>2)*13+frame*11)%140;pixels[i+1]=80+((cy>>2)*11)%152;pixels[i+2]=120+((cx+cy)>>2)%120;pixels[i+3]=255;
  }
  return (await sharp(pixels,{raw:{width,height,channels:4}}).png().toBuffer()).toString('base64');
}
export function fixture({approved=true,reject=false,repeated=false,planOverride,providerRefusal,providerNames=['gemma','flux','gemini','pixellab'],geminiOnly=false,cap=Infinity,cacheScope=null}={}){
  const rows=new Map(),holds=new Map(),leases=new Set(),log=[];
  const settings=Object.fromEntries(providerNames.map(p=>[p,{enabled:true,reuseTerms:'TEST ONLY',maxAnimationMicrousd:30}]));
  const providers={
    ceiling:(provider,op)=>op==='image'?7:op==='animation'?30:2,
    async json(provider,instruction,image,schema){
      log.push(provider+':'+(image?'review':'plan'));
      if(providerRefusal===(image?'review':'plan'))throw Object.assign(Error('Prepayment declined'),{unbilledRefusal:true});
      if(image && schema?.properties?.prepare){
        const arena=instruction.includes('"mode":"shooter"');
        const value={usable:true,name:arena?'Orbital Wasp':'Tide Sentinel',action:arena?'projectile':'strike',
          idle:[4],walk:[0,1,2,3],prepare:[4,5],attack:[5,6,7],recover:[7,4]};
        return {value,cost:1,model:'fixture-review'};
      }
      if(image)return {value:{subject:!reject,style:true,usable:true,view:true,motion:true},cost:1,model:'fixture-vision'};
      const ctx=JSON.parse(instruction.split('\n').at(-1));
      const edit=ctx.missing.some(m=>m.role==='edit');
      const targets=edit?['player']:Object.keys(ctx.slots).filter(k=>!ctx.slots[k]);
      if(!targets.length)targets.push('background_far');
      const plan={world:'Pelagic observatory',style:ctx.artFamily ? 'teal glass, coral highlights, '+ctx.artFamily+' silhouettes' : 'teal glass, coral highlights, readable pixel silhouettes',
        unsupported:[],assets:targets.map(slot=>({slot,subject:slot==='player'?(edit?'clockwork heron':'coral diver'):slot+' of a pelagic observatory',
          body:'other',addresses:ctx.missing.map((_,i)=>i)}))};
      return {value:planOverride?.(ctx,plan) || plan,cost:1,model:'fixture-planner'};
    },
    async image(provider,text,spec){
      log.push(provider+':image');return {value:await testImage(spec,repeated),cost:3,model:'fixture-image'};
    }
  };
  const storage={
    search:async(words,mode)=>[...rows.values()].filter(v=>v.origin==='generated' && v.mode===mode).map(({id,world,style,role,body,subject,mode,rights})=>({id,world,style,slot:role,body,subject,mode,rights})),
    claim:async k=>{if(leases.has(k))return false;leases.add(k);return true;},
    release:async k=>leases.delete(k),
    get:async k=>rows.get(k),put:async(k,v)=>rows.set(k,v),
    reserve:async({id,ceiling})=>{
      if(!approved || holds.has(id) || [...holds.values()].reduce((a,b)=>a+b,0)+ceiling>cap)throw Object.assign(Error('Test budget denied'),{capacity:true});
      holds.set(id,ceiling);
    },settle:async(id,actual)=>holds.set(id,actual)
  };
  const broker=createArtBroker({secret:'test-only-signing-key',settings,storage,providers,geminiOnly,cacheScope});
  return {broker,rows,log,holds,settings,storage,providers};
}
if(process.argv.includes('--stdio')){
  const {broker}=fixture(process.argv.includes('--gemini')?{providerNames:['gemini'],geminiOnly:true}:{});
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of lines){
    try{const response=await broker(JSON.parse(line),'test-guest');console.log(JSON.stringify({status:200,response}));}
    catch(e){console.log(JSON.stringify({status:e.status || 422,response:{error:e.message,code:e.code}}));}
  }
}
