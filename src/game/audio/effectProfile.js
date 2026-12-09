// Mode- and setting-dependent variations of the local, already licensed effect bank.
// No provider calls; clip aliases provide distinct feedback for loot events.
export function effectProfile(gameType, track) {
  if(gameType!=='platformer') return 'default';
  return ['fantasy','desert','forest','ice','volcanic','japan-traditional','japan-battle'].includes(track)?'quest-organic':'quest-tech';
}
export function resolveEffectCue(cue, profile='default') {
  if(cue==='heal') return {cue:'pickup',rate:1.28};
  if(cue==='ward') return {cue:'projectileImpact',rate:.78};
  if(cue==='upgrade') return {cue:'waveComplete',rate:1.12};
  if(profile==='quest-organic') {
    const rates={jump:1.10,landing:.85,melee:.88,punch:.9,questShot:.83,projectileImpact:.84,enemyDamage:.90,enemyDefeat:.86,playerDamage:.93,pickup:1.05};
    return {cue,rate:rates[cue]||1};
  }
  if(profile==='quest-tech') return {cue,rate:({questShot:1.15,melee:1.05,projectileImpact:1.1,pickup:1.16})[cue]||1};
  return {cue,rate:1};
}
