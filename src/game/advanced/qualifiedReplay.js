import {offlineArtPreview} from './environment.js';
import {artFamilies} from './artFamilyStyles.js';
import {modes} from './artContract.js';
import {findQualifiedWorld} from './qualifiedWorlds.js';
import {approvedGeminiArt,isLegacyRunnerRoleSet,requiredGeminiRoles,sameGeminiRoleSet} from './geminiArt.js';

export function qualifiedSelection(){
  if(!offlineArtPreview || typeof window==='undefined')return null;
  const query=new URLSearchParams(window.location.search);
  const prompt=query.get('prompt'),mode=query.get('mode'),artFamily=query.get('style');
  if(query.get('replay')!=='qualified' || !prompt || prompt.length>2400 ||
    !modes.includes(mode) || !Object.hasOwn(artFamilies,artFamily))return null;
  const selection={prompt,mode,artFamily,...(query.get('boss')==='off' && mode!=='runner'?{bossEnabled:false}:{})};
  const world=findQualifiedWorld(selection);
  return world?{...selection,...(world.arenaPerspective?{arenaPerspective:world.arenaPerspective}:{})}:null;
}

// Only an explicit link to the protected build can replay its reviewed snapshot.
export async function replayRequest(brief,family,restoreSaved=false){
  const selection=restoreSaved?{...brief,artFamily:family}:qualifiedSelection();
  if(!selection || selection.prompt!==brief.prompt || selection.mode!==brief.mode || selection.artFamily!==family || selection.bossEnabled!==brief.bossEnabled)return;
  const listed=findQualifiedWorld(selection);
  // Saved historical snapshots may use the original root. Its manifest still
  // has to match the requested prompt, mode, family, boss and perspective.
  if(!listed && !restoreSaved)return;
  const world=listed || {slug:'',arenaPerspective:brief.arenaPerspective};
  if(world.arenaPerspective!==brief.arenaPerspective)return;
  const root='/qualified-world'+(world.slug?'/'+world.slug:'');
  const response=await fetch(root+'/world.json');
  if(!response.ok || !response.headers.get('content-type')?.includes('json')){
    if(restoreSaved)return;
    throw Error('This saved playtest is unavailable.');
  }
  const saved=await response.json();
  if(saved.prompt!==selection.prompt || saved.mode!==selection.mode || saved.artFamily!==family || saved.bossEnabled!==selection.bossEnabled || saved.arenaPerspective!==world.arenaPerspective){
    if(restoreSaved)return;
    throw Error('This link does not match the saved playtest.');
  }
  let roles=Object.keys(saved.assets || {});
  if(selection.mode==='runner' && roles.some(role=>['projectile','enemy'].includes(role))){
    if(!isLegacyRunnerRoleSet(roles) || !roles.every(role=>approvedGeminiArt(saved.assets[role],role,'runner',family)))
      throw Error('Unverified historical Runner playtest.');
    roles=roles.filter(role=>!['projectile','enemy'].includes(role));
  }
  if(selection.mode==='shooter' && roles.includes('heavy') &&
    (!sameGeminiRoleSet(roles,requiredGeminiRoles('shooter',selection.bossEnabled,true)) ||
      !roles.every(role=>approvedGeminiArt(saved.assets[role],role,'shooter',family))))
    throw Error('Unverified historical Shooter playtest.');
  if(!sameGeminiRoleSet(roles,requiredGeminiRoles(selection.mode,selection.bossEnabled,roles.includes('heavy'))))throw Error('Incomplete saved playtest.');
  let activeRoles=roles;
  return async body=>{
    if(body.action==='plan'){
      activeRoles=selection.mode==='shooter' && !Object.hasOwn(body.slots || {},'heavy')?roles.filter(role=>role!=='heavy'):roles;
      return {world:saved.world,style:saved.style,reuse:saved.reuse,calls:[],assets:activeRoles.map(slot=>({slot,ticket:slot}))};
    }
    if(!activeRoles.includes(body.ticket))throw Error('Unverified playtest asset.');
    const asset=saved.assets[body.ticket];
    if(!asset || !/^[a-f0-9]{64}$/.test(asset.hash) || asset.mode!==selection.mode ||
      !approvedGeminiArt(asset,body.ticket,selection.mode,family) || asset.arenaPerspective!==world.arenaPerspective)throw Error('Unverified playtest asset.');
    const file=await fetch(root+'/'+asset.hash+'.png');
    if(!file.ok)throw Error('The saved artwork is unavailable.');
    const blob=await file.blob();
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
    });
    return {asset:{...asset,data},source:'generated-cache',calls:[]};
  };
}
