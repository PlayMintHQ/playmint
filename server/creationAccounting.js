import {createHash} from 'node:crypto';
import {referenceEntitlement} from './promptReferences.js';

const messages={quota:'Your monthly creation allowance is reserved or used. Completed games can be replayed.',
  busy:'Several creations are already in progress. Resume an existing game or try again shortly.',
  incomplete:'The game is still missing approved artwork.',closed:'This creation has ended. Select Generate to resume from the approved artwork.'};
export async function accountArt({body,guest,user,storage,execute}){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body?.run || ''))
    throw Object.assign(Error('Invalid creation id.'),{status:400});
  const event=async(name,details={},optional=false)=>{
    const state=await storage.creationEvent(body.run,guest,name,details);
    if(state==='ok' || (optional && state==='missing'))return state;
    throw Object.assign(Error(messages[state] || 'Invalid creation session.'),{status:['busy','quota'].includes(state)?429:409});
  };
  if(['played','replayed','failed'].includes(body.action)){
    await event(body.action,{},true);return {ok:true};
  }
  if(!['gameplay','plan','render'].includes(body.action))throw Object.assign(Error('Unknown artwork operation.'),{status:400});
  if(body.action!=='render' && !body.cacheOnly){
    const family=body.artFamily || 'pixel';
    if(!['platformer','runner','shooter'].includes(body.mode) || !['pixel','illustrated','cinematic'].includes(family) ||
       typeof body.prompt!=='string' || body.prompt.length>2400)throw Object.assign(Error('Invalid creation brief.'),{status:400});
    await event('open',{mode:body.mode,family,key:createHash('sha256').update(body.prompt).digest('hex'),
      tier:user?(referenceEntitlement(user).plan || 'free'):'guest',reference:!!body.referenceToken});
  }
  if(body.action==='plan' && !body.cacheOnly){
    const identity=[body.slots,body.missing,body.arenaPerspective,body.bossEnabled,body.referenceToken];
    await event('bind-plan',{key:createHash('sha256').update(JSON.stringify(identity)).digest('hex')});
  }
  const metered={...storage,reserve:async request=>{await event('admit');return storage.reserve(request);}};
  try{
    const reply=await execute(metered);
    if(body.action==='plan' && !body.cacheOnly){
      await event('plan',{slots:reply.assets.map(a=>a.slot),reference:!!body.referenceToken});
      reply.trackFirstFrame=true;
    }
    if(reply.asset)await event('asset',{slot:reply.asset.role,source:reply.source},true);
    return reply;
  }catch(e){
    if(!body.cacheOnly && !['art_visual_retryable','art_boss_recovery','art_request_claimed','art_text_pending'].includes(e.code))
      await event('failed',{},true).catch(()=>{});
    throw e;
  }
}
