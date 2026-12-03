import { arcadeRevision, resolveFamily } from './families.js';
const VERSION = 1;
const perspectives = { runner: 'side', platformer: 'side', shooter: 'topdown' };
const materials = {
  forest: ['moss-covered stone and dark soil', 'dappled canopy light'],
  city: ['dark alloy, asphalt and neon trim', 'cool light with controlled neon reflections'],
  lava: ['basalt and ember-lit rock', 'warm light reflected from molten surfaces'],
  ice: ['frosted stone and compact snow', 'cool diffuse light with pale highlights'],
  space: ['matte alloy and ceramic panels', 'directional light with small luminous accents'],
  desert: ['sandstone and dry sediment', 'warm directional sunlight'],
  default: ['stone and soil', 'soft directional light'],
};
const brief = (text, max) => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '';

export function makeArtDirection(config, design = {}) {
  const { gameType, themeKey } = config;
  if (!Object.hasOwn(perspectives, gameType)) return null;
  const theme = Object.hasOwn(materials, themeKey) ? themeKey : 'default';
  const [material, lighting] = materials[theme];
  const { colorPalette, accentPalette } = design.styleGuide || {};
  const request = config.sourcePrompt || config.userPrompt || '';
  const family = resolveFamily(config.artFamilyChoice || config.artFamily, request);
  const painted = family !== 'retro';
  return {
    version: VERSION,
    mode: gameType,
    family,
    ...(!painted && { revision: arcadeRevision }),
    view: perspectives[gameType],
    theme,
    style: family === 'cinematic' ? 'cinematic semi-realistic painting' : painted ? 'premium painted illustration' : 'sculpted arcade pixel art, selective outlines and hue-shifted shade ramps',
    palette: brief(colorPalette, 160) || null,
    accent: brief(accentPalette, 100) || null,
    material: brief(design.subjects?.floor, 160) || material,
    lighting,
    // Source detail guides. Gameplay dimensions still come from Phaser.
    density: painted ? 'fine painted material detail' : gameType === 'shooter' ? 'compact top-down clusters' : 'fine side-view clusters',
  };
}

export function readArtDirection(config) {
  const direction = config.assetMeta?.visualQuality?.direction;
  if (direction?.version !== VERSION || !Object.hasOwn(perspectives, config.gameType)) return null;
  const theme = Object.hasOwn(materials, config.themeKey) ? config.themeKey : 'default';
  return direction.mode === config.gameType && direction.view === perspectives[config.gameType] &&
    direction.theme === theme ? direction : null;
}

export function artDirectionKey(direction) {
  if (direction?.version !== VERSION) return null;
  const { mode, view, theme, style, palette, accent, material, lighting, density } = direction;
  return JSON.stringify([VERSION, mode, view, theme, style, palette, accent, material, lighting, density]);
}

// Only an asset with an explicit identity and technical acceptance can serve as
// a verified replacement. The existing game-cache restore path remains usable
// for previously saved art without a quality contract.
export function isVisualReplacementCompatible(need, asset) {
  return !!need?.identity && !!need.directionKey && !!need.geometryKey &&
    asset?.verifiedIdentity === need.identity && asset.slot === need.slot &&
    asset.directionKey === need.directionKey && asset.geometryKey === need.geometryKey &&
    asset.report?.status === 'pass';
}

export function directionPrompt(direction) {
  if (!direction) return '';
  const view = direction.view === 'topdown'
    ? 'Keep every playable object in directly overhead orthographic view; keep floor materials flat.'
    : 'Keep gameplay in orthographic side view with a stable foot baseline and a clearly lit walkable lip.';
  const arcade = direction.revision === arcadeRevision ? {
    platformer: 'Gothic arcade staging adapted to the requested world. Articulate capes, armor joints and attack anticipation. Separate distant silhouettes from chipped playable ledges.',
    runner: 'Model volumes with warm key light and cool reflected shadows. Show compression and extension of the same runner. Stage obstacles against quieter layers and pick out the landing edge.',
    shooter: 'Give upright figures and cover visible side faces under a consistent high-angle light. Separate weapon recoil, muzzle flare and dropped loot from the floor pattern.',
  }[direction.mode] : '';
  return `Shared world art direction: ${arcade} ${view} Use ${direction.density}, consistent pixel cluster size, restrained foreground accents and ${direction.lighting}. Ground, ledges and platforms share the material ${direction.material}. Preserve the named character, equipment and silhouette across frames; use darker background values so the cast and projectiles read clearly.`;
}

const effects = {
  city: { impact: 0x7ceeff, hit: 0xeecafa },
  space: { impact: 0xa2e9ff, hit: 0xffce88 },
  forest: { impact: 0xb9edce, hit: 0xffcd86 },
  lava: { impact: 0xfeb779, hit: 0xffd184 },
  ice: { impact: 0xd1effd, hit: 0xe9a4cd },
};

export function sceneEffectAccent(direction, cue, fallback) {
  return effects[direction?.theme]?.[cue] ?? fallback;
}
