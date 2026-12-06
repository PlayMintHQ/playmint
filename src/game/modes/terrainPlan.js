import { healthPreset, stageRandom } from '../progression.js';
import { buildSurfaceGraph, flightTime, surfaceNear, surfaceRoutes } from './surfaceNavigation.js';

const kinds = ['void', 'water', 'lava'];
const hazardWords = {
  lava: '\\b(?:lava|lave|magma|molten (?:river|pool|pit)|fire (?:pools?|pits?)|burning ground|bassins? de lave|fosses? de feu|brasier[s]?)\\b',
  water: '\\b(?:water|eau|rivers?|rivieres?|canals?|moats?|deep pools?|flood(?:ed|ing)?)\\b',
  void: '\\b(?:chasms?|pits?|gaps?|canyons?|ravines?|broken bridges?|voids?|crevices?)\\b',
};

export function selectTerrain(config) {
  const { gameType, sourcePrompt = '', themeKey, assetMeta } = config;
  if (gameType !== 'runner' && gameType !== 'platformer') return undefined;
  const prompt = String(sourcePrompt).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if (/\b(?:continuous ground|unbroken ground|flat (?:ground|terrain|floor)|no (?:terrain gaps|gaps|pits|chasms|hazards)|without (?:terrain gaps|gaps|pits|hazards))\b/.test(prompt)) {
    return { version: 1, kind: 'none' };
  }

  const tags = Array.isArray(assetMeta?.tags) ? assetMeta.tags.map((tag) => String(tag).toLowerCase()) : [];
  const theme = config.dynamicAssetUrls ? tags : [themeKey];
  const excluded = kinds.filter((kind) =>
    new RegExp(`\\b(?:no|without|avoid|sans)\\s+(?:any\\s+|de\\s+)?(?:${hazardWords[kind]})`).test(prompt));
  const explicit = kinds.slice().reverse().find((kind) => !excluded.includes(kind) &&
    new RegExp(hazardWords[kind]).test(prompt));
  const volcanic = theme.some((tag) => ['volcanic', 'lava', 'volcano'].includes(tag));
  const forest = theme.some((tag) => ['forest', 'jungle', 'rainforest'].includes(tag));
  const key = volcanic === forest ? 'void' : volcanic ? 'lava' : 'water';
  return { version: 1, kind: explicit || (excluded.includes(key) ? 'none' : key) };
}

export function readTerrain(config) {
  if (config.gameType !== 'platformer' && config.gameType !== 'runner') return null;
  const field = config.terrain;
  return field?.version === 1 && kinds.includes(field.kind) ? field : null;
}

function terrainTier(difficulty, stage) {
  const tier = ['Easy', 'Normal', 'Hard', 'Ultra Hard'].indexOf(healthPreset(difficulty).label);
  return Math.min(3, tier + (stage - 1) * 0.4);
}

export function groundRect(left, right, y) {
  return { left, right, top: y, bottom: y + 260 };
}

export function hasQuestRoute(ground, solids, shape, motion, spawnX, floorY) {
  const nodes = buildSurfaceGraph(ground, solids, shape,
    { ...motion, jump: motion.jump * 0.94, speed: motion.speed * 0.82 });
  const first = surfaceNear(nodes, spawnX, floorY);
  const forward = new Set([...surfaceRoutes(first).keys()].map((node) => node.support));
  const tail = ground.at(-1);
  const last = surfaceNear(nodes, (tail.left + tail.right) / 2, tail.top);
  const backward = new Set([...surfaceRoutes(last).keys()].map((node) => node.support));
  return ground.every((tile) => forward.has(tile) && backward.has(tile));
}

export function questTerrain({ config, stage, floorY, worldWidth, motion, shape, spawnX, exitX, kind }) {
  // Player acceleration, active body width and the descending Arcade crossing
  // all consume part of the mathematical reach. Keep the route well inside it.
  const tier = terrainTier(config.difficulty, stage);
  const reach = 2 * motion.jump / motion.gravity * motion.speed;
  const halfWidth = Math.max(-shape.left, shape.right);
  const width = Math.min(90 + tier * 20, reach * (0.50 + tier * 0.025) - halfWidth * 2 - 22);
  const end = exitX - (stage === config.progression?.levels ? 425 : 245);
  if (width < 44 || end - spawnX < 800) return null;
  const count = Math.min(5, Math.max(1, Math.floor((end - spawnX) / (940 - tier * 82))));
  const maxRise = Math.min(47, motion.jump ** 2 / (2 * motion.gravity) * (0.23 + tier * 0.035));
  const rnd = stageRandom(config.layoutSeed || config.sourcePrompt || config.gameName || 'quest terrain', stage);

  for (const grade of [1, 0.74, 0.54]) {
    const gaps = [];
    const ground = [];
    let left = 0, y = floorY;
    for (let i = 0; i < count; i++) {
      const x = spawnX + 430 + (end - spawnX - 440) * (i + 0.47) / count;
      const gapWidth = Math.max(38, width * grade * (0.86 + rnd() * 0.14));
      const nextY = i === count - 1 ? floorY : floorY + (i % 2 ? 1 : -1) * maxRise * grade;
      ground.push(groundRect(left, x, y));
      gaps.push({ left: x, right: x + gapWidth, top: Math.max(y, nextY) + 35, kind });
      left = x + gapWidth;
      y = nextY;
    }
    ground.push(groundRect(left, worldWidth, floorY));
    if (hasQuestRoute(ground, ground, shape, motion, spawnX, floorY)) return { ground, gaps };
  }
  return null;
}

export function runnerGapWidth({ speed, jump, gravity, playerWidth, difficulty, stage }) {
  const airtime = flightTime(0, jump, gravity) ?? 0;
  const tier = terrainTier(difficulty, stage);
  const width = speed * Math.max(0, airtime * (0.58 + tier * 0.035) - 0.12) - playerWidth - 16;
  return width >= 45 ? Math.round(Math.min(width, 92 + tier * 18)) : 0;
}

export function runnerGapSpacing(speed, difficulty, stage) {
  return Math.max(1040, speed * (3.85 - terrainTier(difficulty, stage) * 0.27));
}
