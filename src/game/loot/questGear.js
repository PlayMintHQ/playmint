export const blades = ['sword','axe','spear'];
export const launchers = ['bow','wand','thrower'];
export const powers = ['fire','ice','lightning','triple','pierce','explosive','boomerang','rapid'];
export const gearLabels = { sword:'Épée',axe:'Hache',spear:'Lance',bow:'Arc',wand:'Bâton',thrower:'Lancer',fire:'Feu',ice:'Glace',lightning:'Éclair',explosive:'Explosion',boomerang:'Boomerang' };
const patterns = { axe:/hache|\baxe\b/i,spear:/lance\b|spear/i,sword:/épée|sword|katana/i,thrower:/shuriken|boomerang|couteau|throwing/i,wand:/bâton|wand|staff|magie/i,bow:/\barc\b|\bbow\b|flèche|arrow/i };
export function questGear(config) {
  const prompt = config.sourcePrompt || config.userPrompt || '';
  const pick = (choices, fallback) => choices.find(id => patterns[id].test(prompt)) || fallback;
  return { blade:pick(blades,config.themeKey==='ice'?'axe':'sword'), launcher:pick(launchers,config.themeKey==='city'?'thrower':'bow'),
    projectile: /boomerang/i.test(prompt)?'boomerang':/feu|fireball/i.test(prompt)?'fire':/glace|ice bolt/i.test(prompt)?'ice':/éclair|lightning/i.test(prompt)?'lightning':null };
}
export function equipmentRewards(config) {
  return !config.actionProjectileEnabled ? [...blades,'melee'] : [...blades,...launchers,...powers,'melee'];
}
