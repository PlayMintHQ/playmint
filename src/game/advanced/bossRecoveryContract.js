export const STATIC_BOSS='static-boss-v1';
// Narrow commands only: do not swallow combined edits or other gameplay requests.
export function bossUpgradeRequest(value){
  const text=String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[.!?]+$/,'');
  return /^(?:(?:regenerate|improve|redraw) (?:the )?boss(?: animation| appearance| graphics)?|(?:regenere|ameliore|redessine) (?:le )?boss|(?:regenere|ameliore|refais) l['’]animation du boss)$/.test(text);
}
export function simplifiedBoss(meta){
  return meta?.role==='boss' && meta.bossPresentation===STATIC_BOSS &&
    meta.frames?.cols===1 && meta.frames?.rows===1 &&
    meta.frames.frameWidth===meta.width && meta.frames.frameHeight===meta.height &&
    !meta.frames.clips && ['strike','charge','projectile'].includes(meta.encounter?.action) &&
    typeof meta.encounter.name==='string' && !!meta.encounter.name.trim();
}

export const ELITE_BOSS='elite-enemy-v1';
// Explicit named/required encounters and private reference jobs are not substituted.
export function allowsEliteBoss(prompt){
  return typeof prompt==='string' && !/\b(?:boss(?:es)?|final|finale|guardian|gardien|champion|defeat|vaincre|affronter|fight|combat(?:tre)?)\b/i.test(prompt);
}
export function eliteBoss(meta){
  return meta?.role==='boss' && meta.origin==='derived' && meta.bossPresentation===ELITE_BOSS &&
    meta.sourceReceipt?.role==='enemy' && meta.sourceReceipt?.origin==='generated' &&
    meta.hash===meta.sourceReceipt.hash && meta.width===meta.sourceReceipt.width && meta.height===meta.sourceReceipt.height &&
    meta.mode===meta.sourceReceipt.mode && (meta.artFamily || 'pixel')===(meta.sourceReceipt.artFamily || 'pixel') &&
    meta.arenaPerspective===meta.sourceReceipt.arenaPerspective && meta.view===meta.sourceReceipt.view &&
    !!meta.frames && JSON.stringify(meta.frames)===JSON.stringify(meta.sourceReceipt.frames) &&
    meta.encounter?.name==='Elite enemy' && meta.encounter?.action==='projectile';
}
