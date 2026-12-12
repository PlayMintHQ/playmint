import {createHmac} from 'node:crypto';
import {normalizedSpec} from '../src/game/advanced/artContract.js';
import {digest} from './artQuality.js';

// Scope discovery to an authenticated account or an opaque browser capability.
// Do not use the network/IP visitor key for semantic asset discovery.
export function artworkCacheScope(secret,account,browser){
  const identity=account?'account:'+account:
    typeof browser==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(browser)?'browser:'+browser.toLowerCase():null;
  return identity?createHmac('sha256',secret).update('art-discovery-v1:'+identity).digest('hex'):null;
}
export async function compatibleGeminiCandidates(storage,context,scope,verified){
  if(!scope || context.referenceIdentity || typeof storage.search!=='function')return [];
  try{
    const rows=storage.searchScoped?await storage.searchScoped(context.prompt,context.mode,context.artFamily || 'pixel',scope,context.arenaPerspective):await storage.search(context.prompt,context.mode);
    const ids=[...new Set(rows.map(r=>r?.id).filter(id=>/^generated-[a-f0-9]{64}$/.test(id)))].slice(0,12);
    const assets=await Promise.all(ids.map(id=>storage.get(id.slice(10)).catch(()=>null)));
    return assets.flatMap((asset,i)=>{
      if(!asset || asset.origin!=='generated' || asset.cacheScope!==scope || asset.privateReferenceOwner ||
        context.slots[asset.role]!==null || asset.id!==ids[i] ||
        asset.arenaPerspective!==context.arenaPerspective ||
        !verified(asset,asset.role,context.mode,context.artFamily))return [];
      const job={slot:asset.role,mode:asset.mode,subject:asset.subject,style:asset.style,world:asset.world,body:asset.body,
        ...(asset.artFamily?{artFamily:asset.artFamily}:{}),...(asset.arenaPerspective?{arenaPerspective:asset.arenaPerspective}:{}),...(asset.bossUpgradeFrom?{bossUpgradeFrom:asset.bossUpgradeFrom}:{})};
      if('generated-'+digest(JSON.stringify(normalizedSpec(job)))!==asset.id)return [];
      return [{...job,id:asset.id}];
    });
  }catch{return [];} // Cache discovery is optional; generation is the fallback.
}
