import {ART_REVISION} from './artContract.js';

export const GEMINI_ART_POLICY='gemini-exact-v1';
export const geminiRoles={
  platformer:['background_far','projectile','player','enemy','floor','obstacle','collectible','platform','exit_exit','boss'],
  runner:['background_far','projectile','player','enemy','floor','obstacle','collectible','exit_exit'],
  shooter:['background_far','projectile','player','enemy','heavy','boss','cover','collectible']
};
export function requiredGeminiRoles(mode,bossEnabled){
  const roles=geminiRoles[mode];
  return bossEnabled===false && roles?.includes('boss')?roles.filter(role=>role!=='boss'):roles;
}
export const pixelDirection='Detailed hand-pixelled environments with crisp pixel clusters, atmospheric depth, deliberate lighting and a consistent pixel scale across scenery, characters and terrain. Keep the setting and palette specific to the brief.';
export const surpriseBrief=mode=>'Invent an original setting, cast and atmosphere for a '+({platformer:'side-view Action Quest',runner:'side-view Runner',shooter:'top-down Shooter Arena'}[mode])+'. Choose the art direction within the selected style.';

export function approvedGeminiArt(meta,role,mode,family='pixel'){
  return meta?.origin==='generated' && /^generated-[a-f0-9]{64}$/.test(meta.id) && /^[a-f0-9]{64}$/.test(meta.hash) &&
    meta.revision===ART_REVISION && meta.role===role && meta.mode===mode && (meta.artFamily || 'pixel')===family &&
    meta.view===(mode==='shooter'?'top':'side') &&
    ['style','view','motion','subject','usable'].every(k=>meta.qa?.[k]===true) &&
    Array.isArray(meta.rights) && meta.rights.length>0 && meta.rights.every(r=>r?.provider==='gemini' && r.terms?.trim()) &&
    Array.isArray(meta.provenance) && meta.provenance.every(p=>p?.provider==='gemini' && p.model && ['image','review'].includes(p.operation)) &&
    ['image','review'].every(op=>meta.provenance.some(p=>p.operation===op));
}
