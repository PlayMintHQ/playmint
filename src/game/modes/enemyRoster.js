import { validatedFixtureTexture, visualFixture, visualFixtureKey } from '../visualQuality/fixtures.js';
import { healthPreset } from '../progression.js';

const cast = {
  'medieval-quest': {
    mode: 'platformer', theme: 'forest', perspective: 'side-view',
    actors: { chaser: 'swordsman', ranged: 'archer', heavy: 'armored-guard' },
  },
  'cyberpunk-arena': {
    mode: 'shooter', theme: 'city', perspective: 'top-down',
    actors: { chaser: 'cyber-runner', ranged: 'sentry-drone', heavy: 'combat-robot' },
  },
};
const roles = ['chaser', 'ranged', 'heavy'];
export const enemyRoles = {
  chaser: { health: 3, speed: 1.08, reach: 38 },
  ranged: { health: 2, speed: 0.78, reach: 335 },
  heavy: { health: 5, speed: 0.60, reach: 64 },
};

export function resolveEncounterRoster(config, textures, catalogPreview=false) {
  if(catalogPreview&&['platformer','shooter'].includes(config.gameType)){
    const roles={chaser:'enemy_chaser',ranged:'enemy_ranged',heavy:'dyn_enemy'};
    if(!Object.values(roles).every(key=>textures.exists(key)))throw new Error('Incomplete library enemy roster');
    const cyber=config.assetMeta?.modeReview==='cyber-arena';
    const identities={chaser:'combat-robot',ranged:'sentry-drone',heavy:'tank'};
    const actors=Object.fromEntries(Object.entries(roles).map(([role,texture])=>[role,{texture,verifiedIdentity:cyber?identities[role]:role}]));
    return {artworkId:'catalog-retro-ruins-'+config.gameType,perspective:config.gameType==='platformer'?'side-view':'top-down',requestedIdentities:cyber?['combat-robot','sentry-drone','tank']:[],actors};
  }
  const entry = config.encounterRoster;
  if (entry?.version !== 1 || !Object.hasOwn(cast, entry.artworkId)) return null;
  const artwork = cast[entry.artworkId];
  if (artwork.mode !== config.gameType || artwork.theme !== config.themeKey) return null;
  // Generated or restored external artwork needs an explicit compatibility review.
  if (config.dynamicAssetUrls || config.preloadedImages?.enemy) return null;
  const { requestedIdentities = [] } = entry;
  if (!Array.isArray(requestedIdentities) || requestedIdentities.length > roles.length ||
      requestedIdentities.some((identity) => !Object.values(artwork.actors).includes(identity))) return null;
  const kit = visualFixture(config);
  const detailed = kit && roles.every((role) => validatedFixtureTexture(textures, kit, role));
  return {
    artworkId: entry.artworkId,
    perspective: artwork.perspective,
    requestedIdentities,
    actors: Object.fromEntries(roles.map((role) => [role, {
      verifiedIdentity: artwork.actors[role],
      texture: detailed ? visualFixtureKey(kit, role) : `encounter-${entry.artworkId}-${role}`,
    }])),
  };
}

export function planEncounter(count, stage, roster) {
  if (!roster || !Number.isSafeInteger(count) || count <= 0) return [];
  const slots = Math.min(count, 20);
  const priority = roster.requestedIdentities.map((identity) =>
    roles.find((role) => roster.actors[role].verifiedIdentity === identity));
  const order = [...new Set([...priority, 'chaser', ...(stage % 2 ? ['ranged', 'heavy'] : ['heavy', 'ranged'])])];
  return Array.from({ length: slots }, (_, i) => order[i] ?? (i % 3 === stage % 3 ? 'ranged' : 'chaser'));
}

const pressureByDifficulty = {
  Easy: { speed: 0.78, projectileSpeed: 175, windup: 930, cooldown: 2500, simultaneous: 1 },
  Normal: { speed: 1, projectileSpeed: 205, windup: 780, cooldown: 2150, simultaneous: 1 },
  Hard: { speed: 1.10, projectileSpeed: 235, windup: 680, cooldown: 1860, simultaneous: 2 },
  'Ultra Hard': { speed: 1.18, projectileSpeed: 260, windup: 610, cooldown: 1610, simultaneous: 2 },
};

export function enemyPressure(difficulty) {
  return pressureByDifficulty[healthPreset(difficulty).label];
}
