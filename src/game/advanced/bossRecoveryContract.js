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
