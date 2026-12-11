import {offlineArtPreview} from './environment.js';
import {artFamilies} from './artFamilyStyles.js';
import {modes} from './artContract.js';

export function qualifiedSelection(){
  if(!offlineArtPreview || typeof window==='undefined')return null;
  const query=new URLSearchParams(window.location.search);
  const prompt=query.get('prompt'),mode=query.get('mode'),artFamily=query.get('style');
  if(query.get('replay')!=='qualified' || !prompt || prompt.length>2400 ||
    !modes.includes(mode) || !Object.hasOwn(artFamilies,artFamily))return null;
  return {prompt,mode,artFamily,...(query.get('boss')==='off' && mode!=='runner'?{bossEnabled:false}:{})};
}

// Only an explicit link to the protected build can replay its reviewed snapshot.
export async function replayRequest(brief,family,restoreSaved=false){
  const selection=restoreSaved?{...brief,artFamily:family}:qualifiedSelection();
  if(!selection || selection.prompt!==brief.prompt || selection.mode!==brief.mode || selection.artFamily!==family || selection.bossEnabled!==brief.bossEnabled)return;
  const response=await fetch('/qualified-world/world.json');
  if(!response.ok || !response.headers.get('content-type')?.includes('json')){
    if(restoreSaved)return;
    throw Error('This saved playtest is unavailable.');
  }
  const saved=await response.json();
  if(saved.prompt!==selection.prompt || saved.mode!==selection.mode || saved.artFamily!==family || saved.bossEnabled!==selection.bossEnabled){
    if(restoreSaved)return;
    throw Error('This link does not match the saved playtest.');
  }
  return async body=>{
    if(body.action==='plan')return {world:saved.world,style:saved.style,reuse:saved.reuse,calls:[],
      assets:Object.keys(saved.assets).map(slot=>({slot,ticket:slot}))};
    const asset=saved.assets[body.ticket];
    if(!asset || !/^[a-f0-9]{64}$/.test(asset.hash) || asset.mode!==selection.mode ||
      !asset.qa?.view || !asset.qa?.subject || !asset.qa?.style || !asset.qa?.usable || !asset.qa?.motion)throw Error('Unverified playtest asset.');
    const file=await fetch('/qualified-world/'+asset.hash+'.png');
    if(!file.ok)throw Error('The saved artwork is unavailable.');
    const blob=await file.blob();
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
    });
    return {asset:{...asset,data},source:'generated-cache',calls:[]};
  };
}
