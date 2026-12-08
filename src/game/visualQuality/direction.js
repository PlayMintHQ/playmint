import { promptWorldBrief,WORLD_BRIEF_REV } from './promptWorldBrief.js';
import {isSemanticDesign} from '../assetPipeline/openPromptPolicy.js';
import { worldMaterials } from './worldMaterials.js';
import {requestedAtmosphere,ATMOSPHERES} from './worldAtmosphere.js';
import { resolveFamily } from './families.js';
import { qualityStyle } from './worldQuality.js';
import { worldComposition, compositionInstruction } from './coherence.js';
import { gameModes } from '../modes/catalog.js';
const VERSION = 1;
const perspectives = Object.fromEntries(gameModes.map(mode => [mode.gameType || mode.id, mode.view]));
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
  const { styleSummary, colorPalette, accentPalette } = design.styleGuide || {};
  const request = config.sourcePrompt || config.userPrompt || '';
  const world = worldMaterials(request);
  const explicit=promptWorldBrief(request);
  const time=requestedAtmosphere(request),atmosphere=time?ATMOSPHERES[time]:null;
  const semantic=isSemanticDesign(design);
  const family = resolveFamily(config.artFamilyChoice || config.artFamily, request);
  const painted = family !== 'retro';
  return {
    version: VERSION,
    mode: gameType,
    family,
    view: perspectives[gameType],
    composition: worldComposition(gameType, request),
    theme,
    ...(explicit?{world:explicit.id,worldBriefRevision:WORLD_BRIEF_REV,worldEra:explicit.era,worldExclusions:explicit.exclusions}:{}),
    style: family === 'cinematic' ? 'cinematic semi-realistic painting' : painted ? 'premium painted illustration' : qualityStyle('retro'),
    palette: atmosphere?.palette || (semantic?brief(colorPalette,160):null) || explicit?.palette || brief(colorPalette, 160) || world?.palette || null,
    accent: (semantic?brief(accentPalette,100):null) || explicit?.accent || brief(accentPalette, 100) || null,
    material: (semantic?brief(design.subjects?.floor,160):null) || explicit?.material || brief(design.subjects?.floor, 160) || world?.material || material,
    lighting:atmosphere?.lighting||(semantic?brief(design.styleGuide?.lighting,160)||'lighting consistent with the requested world and reference artwork':null)||explicit?.lighting||lighting,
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
  const { mode, view, theme, style, palette, accent, material, lighting, density, composition } = direction;
  return JSON.stringify([VERSION, mode, view, theme, style, palette, accent, material, lighting, density, composition]);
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
  return `Shared world art direction: ${view} ${compositionInstruction(direction.composition)} ${qualityStyle(direction.family)} Use ${direction.density}, ${direction.family === 'retro' ? 'consistent pixel cluster size' : 'consistent painted contour treatment and material finish, no pixel-art simplification'}, restrained foreground accents and ${direction.lighting}. Ground, ledges and platforms share the material ${direction.material}. ${direction.worldEra?'World period: '+direction.worldEra+'. '+direction.worldExclusions+'.':''} Preserve the named character, equipment and silhouette across frames; use darker background values so the cast and projectiles read clearly.`;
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
