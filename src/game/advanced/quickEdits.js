import { interpretArt } from './brief.js';

// Closed phrases make edits atomic: an unknown qualifier cannot silently disappear.
const normal = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .trim().replace(/[.!?]+$/,'').replace(/^(?:please |s'il te plait |peux-tu )/,'');
const worlds = {
  'fire':'Volcanic world','lava':'Volcanic world','volcanique':'Volcanic world','feu':'Volcanic world',
  forest:'Forest',foret:'Forest',space:'Space',spatial:'Space',ice:'Glacier',glace:'Glacier',
  'african city':'African city','ville africaine':'African city','cyberpunk rooftop':'Cyberpunk rooftop'
};
const enemies = {robot:'robot',robots:'robot',alien:'alien',aliens:'alien',extraterrestres:'alien',
  spiders:'spider',spider:'spider',araignees:'spider',squelettes:'skeleton',skeletons:'skeleton'};
const speeds = {shooter:['shooterMoveSpeed',260,100,500],platformer:['actionWalkSpeed',420,200,600],runner:['runSpeed',350,150,800]};

export function previewQuickEdit(config, instruction) {
  const text=normal(instruction);
  if (/^(?:(?:make|turn|set) (?:it |the game )?(?:to )?|(?:mets?|passe|mettre) (?:le jeu )?(?:a |en |de )?(?:la |le )?)?(night(?:time)?|nuit|jour|day(?:time)?)$/.test(text))
    return {changes:{quickLighting:/night|nuit/.test(text)?'night':'day'}};
  if (config.gameType==='platformer') {
    const ranged=/^(enable|disable|add|remove|active|desactive|ajoute|retire) (?:les |le |des |the )?(?:projectiles?|tir a distance|ranged attack)$/.exec(text);
    if (ranged) return {changes:{actionProjectileEnabled:!['disable','remove','desactive','retire'].includes(ranged[1])}};
  }
  const speed=/^(?:(?:make (?:the |my )?(?:player |hero |game )?(?:move )?)|(?:rends? |rendre )?(?:le |mon )?(?:joueur |heros |personnage )?(?:plus )?)?(faster|slower|rapide|lent)$/.exec(text);
  if (speed && Object.hasOwn(speeds,config.gameType)) {
    const [field,base,min,max]=speeds[config.gameType];
    const current=config[field]??base;
    const value=Math.min(max,Math.max(min,Math.round(current*(/faster|rapide/.test(speed[1])?1.3:.7))));
    return current===value?{error:'This speed limit has already been reached.'}:{changes:{[field]:value}};
  }
  const enemy=/^(?:(?:replace|change|swap) (?:the )?enem(?:y|ies) (?:with|to|for)|(?:remplace[rz]?|change[rz]?) (?:les )?ennemis (?:par|en)) (?:des |les |some )?(.+)$/.exec(text);
  if (enemy) return Object.hasOwn(enemies,enemy[1])?{enemy:enemies[enemy[1]]}:{error:'Available enemies: robots, spiders, aliens and skeletons.'};
  const world=/^(?:(?:change|turn|transform) (?:this|it|the world) (?:into|to) (?:a |an )?|(?:change[rz]?|transforme[rz]?|passe[rz]?) (?:le |ce )?(?:monde |jeu )?(?:en |dans )?(?:un monde |un |une )?(?:de )?)(.+?)(?: world)?$/.exec(text);
  if (world && Object.hasOwn(worlds,world[1])) return {world:worlds[world[1]]};
  // Keep the whole subject when the user describes a world and its cast.
  const subject=(world?.[1] || text).replace(/\bfire world\b/,'volcanic world');
  if (Object.hasOwn(speeds,config.gameType)) {
    const brief=interpretArt(subject,config.gameType);
    if (brief.environment && !brief.missing.length) {
      return {world:subject, explicitCast:/\b(?:spiders?|araignees?|aliens?|extraterrestres?|skeletons?|squelettes?|drones?|tanks?|robots?|monsters?|monstres?)\b/.test(subject)};
    }
    if (world && /\b(?:world|monde|biome|into)\b/.test(text)) return {error:'Available worlds include forest, space, glacier, volcanic and African city. Use a matching cast from the library.'};
  }
  return null;
}
