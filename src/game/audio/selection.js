import { QUICK_START_WORLDS } from '../quickStart.js';

const quickStartTracks = new Map(Object.entries({
  'ice-kingdom': 'ice',
  'ice-fortress': 'ice',
  'lava-rivers': 'volcanic',
  'lava-fortress': 'volcanic',
  'enchanted-forest': 'forest',
  'mushroom-village': 'forest',
  'jungle-temple': 'forest',
  'neon-city': 'futuristic',
  'african-future': 'futuristic',
  'cyber-rooftop': 'futuristic',
  'deep-space': 'futuristic',
  'space-hangar': 'futuristic',
  'desert-giants': 'desert',
  'desert-outpost': 'desert',
  'sky-castle': 'fantasy',
  'sky-ruins': 'fantasy',
}));

const builtInTracks = new Map([
  ['ice', 'ice'], ['forest', 'forest'], ['lava', 'volcanic'],
  ['city', 'futuristic'], ['space', 'futuristic'],
]);

const environmentTags = new Map(Object.entries({
  medieval: 'fantasy', fantasy: 'fantasy', 'dark fantasy': 'fantasy', 'medieval fantasy': 'fantasy',
  cyberpunk: 'futuristic', futuristic: 'futuristic', 'neon city': 'futuristic', 'space station': 'futuristic',
  forest: 'forest', jungle: 'forest', rainforest: 'forest',
  ice: 'ice', snow: 'ice', winter: 'ice', arctic: 'ice',
  desert: 'desert', dunes: 'desert', 'sandy desert': 'desert',
  lava: 'volcanic', volcano: 'volcanic', volcanic: 'volcanic',
}));

export function selectMusic({ themeKey, secondaryThemeKey, quickStartWorld, sourcePrompt, assetMeta, gameType }, usesGeneratedArt) {
  // The built-in replacement artwork takes priority over the requested world.
  if (!usesGeneratedArt) return builtInTracks.get(themeKey) ?? 'neutral';
  if (quickStartWorld) {
    const pool = gameType === 'shooter' ? QUICK_START_WORLDS.topdown : QUICK_START_WORLDS.side;
    const world = pool.find(({ id }) => id === quickStartWorld);
    if (world && world.prompt === sourcePrompt) return quickStartTracks.get(world.id) ?? 'neutral';
  }

  // Tags describe the actual art set, including art restored from a cache.
  // Use a single clear setting. A genre tag can coexist with an environment.
  const tags = Array.isArray(assetMeta?.tags) ? assetMeta.tags : [];
  const categories = new Set(tags.map((tag) => environmentTags.get(tag)).filter(Boolean));
  if (categories.size > 1) categories.delete('fantasy');
  if (categories.size === 1) return categories.values().next().value;
  if (categories.size > 1 || (secondaryThemeKey && secondaryThemeKey !== themeKey)) return 'neutral';

  // 'city' also describes ordinary modern cities. Use a sci-fi soundtrack
  // for generated city art only when the world or art metadata identifies it.
  if (themeKey !== 'city' && builtInTracks.has(themeKey)) return builtInTracks.get(themeKey);
  if (gameType === 'shooter' && (tags.includes('battlefield') || tags.includes('combat arena'))) return 'combat';
  return 'neutral';
}
