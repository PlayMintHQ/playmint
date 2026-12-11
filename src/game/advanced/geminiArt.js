import {ART_REVISION} from './artContract.js';
import {simplifiedBoss,eliteBoss} from './bossRecoveryContract.js';

export const GEMINI_ART_POLICY='gemini-exact-v1';
export const geminiRoles={
  platformer:['background_far','projectile','player','enemy','floor','obstacle','collectible','platform','exit_exit','boss'],
  runner:['background_far','player','floor','obstacle','collectible','exit_exit'],
  shooter:['background_far','projectile','player','enemy','boss','cover','collectible']
};
// Read compatibility only. Runner uses obstacle art, not enemy/projectile art.
export const legacyRunnerGeminiRoles=['background_far','projectile','player','enemy','floor','obstacle','collectible','exit_exit'];
export const intermediateRunnerGeminiRoles=['background_far','player','enemy','floor','obstacle','collectible','exit_exit'];
export const sameGeminiRoleSet=(roles,expected)=>Array.isArray(roles) && roles.length===expected.length && expected.every(role=>roles.includes(role));
export const isLegacyRunnerRoleSet=roles=>[legacyRunnerGeminiRoles,intermediateRunnerGeminiRoles].some(expected=>sameGeminiRoleSet(roles,expected));
export const hasLegacyShooterHeavy=(config,existing)=>config.gameType==='shooter' &&
  [existing?.slots,config.assetMeta?.slots,config.assetMetaLite?.slots].some(slots=>/^[a-f0-9]{64}$/.test(slots?.heavy?.hash || ''));
export const matchesSavedGeminiArt=(snapshot,slots,mode)=>Object.entries(snapshot || {}).every(([role,meta])=>
  (mode==='runner' && ['projectile','enemy'].includes(role)) || !meta.hash || meta.hash===slots?.[role]?.hash);
export function requiredGeminiRoles(mode,bossEnabled,keepLegacyHeavy=false){
  const roles=mode==='shooter' && keepLegacyHeavy?geminiRoles.shooter.flatMap(role=>role==='enemy'?[role,'heavy']:[role]):geminiRoles[mode];
  return bossEnabled===false && roles?.includes('boss')?roles.filter(role=>role!=='boss'):roles;
}
export const pixelDirection='Detailed hand-pixelled environments with crisp pixel clusters, atmospheric depth, deliberate lighting and a consistent pixel scale across scenery, characters and terrain. Keep the setting and palette specific to the brief.';
export const surpriseBrief=mode=>'Invent an original setting, cast and atmosphere for a '+({platformer:'side-view Action Quest',runner:'side-view Runner',shooter:'top-down Shooter Arena'}[mode])+'. Choose the art direction within the selected style.';

export function approvedGeminiArt(meta,role,mode,family='pixel'){
  if(role==='boss' && eliteBoss(meta))return /^generated-[a-f0-9]{64}$/.test(meta.id) && meta.revision===ART_REVISION && meta.mode===mode && (meta.artFamily || 'pixel')===family && approvedGeminiArt(meta.sourceReceipt,'enemy',mode,family);
  return (!meta?.bossPresentation || simplifiedBoss(meta)) && meta?.origin==='generated' && /^generated-[a-f0-9]{64}$/.test(meta.id) && /^[a-f0-9]{64}$/.test(meta.hash) &&
    meta.revision===ART_REVISION && meta.role===role && meta.mode===mode && (meta.artFamily || 'pixel')===family &&
    meta.view===(mode==='shooter'?'top':'side') &&
    ['style','view','motion','subject','usable'].every(k=>meta.qa?.[k]===true) &&
    Array.isArray(meta.rights) && meta.rights.length>0 && meta.rights.every(r=>r?.provider==='gemini' && r.terms?.trim()) &&
    Array.isArray(meta.provenance) && meta.provenance.every(p=>p?.provider==='gemini' && p.model && ['image','review'].includes(p.operation)) &&
    ['image','review'].every(op=>meta.provenance.some(p=>p.operation===op));
}
