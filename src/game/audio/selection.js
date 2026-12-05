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
  'african-future': 'desert',
  'cherry-blossom': 'fantasy',
  'pirate-cove': 'fantasy',
  'haunted-graveyard': 'fantasy',
  'steampunk-factory': 'fantasy',
  'sunken-temple': 'fantasy',
  'midnight-carnival': 'fantasy',
  'candy-land': 'forest',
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
  // Arena music is mode-first. Future variants here must all be combat tracks.
  if (gameType === 'shooter') return 'combat';

  // The built-in replacement artwork takes priority over the requested world.
  if (!usesGeneratedArt) return builtInTracks.get(themeKey) ?? 'neutral';
  if (quickStartWorld) {
    const world = QUICK_START_WORLDS.side.find(({ id }) => id === quickStartWorld);
    if (world && world.prompt === sourcePrompt) return quickStartTracks.get(world.id) ?? 'neutral';
  }

  // Tags describe the actual art set, including art restored from a cache.
  // Use a single clear setting. A genre tag can coexist with an environment.
  const tags = Array.isArray(assetMeta?.tags) ? assetMeta.tags : [];
  const categories = new Set(tags.map((tag) => environmentTags.get(tag)).filter(Boolean));
  if (categories.size > 1) categories.delete('fantasy');
  if (gameType === 'platformer') {
    const world=String(sourcePrompt||'').toLowerCase();
    // The requested setting can disambiguate actual mixed world tags; never use it for static fallback artwork.
    if (/\b(desert|dunes|sandstone|sahara|safari|oasis|marrakech|arabian)\b/.test(world) && (categories.has('desert') || categories.has('futuristic') || !categories.size)) return 'desert';
    if (categories.size === 0 && /\b(samurai|feudal|castle|temple|medieval|pirate|ancient ruins)\b/.test(world)) return 'fantasy';
    if (categories.size > 1 && categories.has('desert')) return 'desert';
  }
  if (categories.size === 1) return categories.values().next().value;
  if (categories.size > 1 || (secondaryThemeKey && secondaryThemeKey !== themeKey)) return gameType==='platformer'?'combat':'neutral';

  // 'city' also describes ordinary modern cities. Use a sci-fi soundtrack
  // for generated city art only when the world or art metadata identifies it.
  if (themeKey !== 'city' && builtInTracks.has(themeKey)) return builtInTracks.get(themeKey);
  return gameType === 'platformer' ? 'combat' : 'neutral';
}
