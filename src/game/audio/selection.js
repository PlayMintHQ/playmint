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
  'cherry-blossom': 'japan-traditional',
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

// Match a specific setting, era and activity, not the broad continent.
// Explicit music instructions can select the Japanese variants even for built-in artwork.
const japanese = /\b(japan(?:ese)?|japon(?:ais(?:e)?)?|tokyo|kyoto|osaka|edo|samurai|samourai|shogun|shogunate|shamisen|shakuhachi|koto|taiko|sakura|shinobi|torii)\b/i;
const futuristic = /\b(cyberpunk|futuristic|futuriste|neon|sci.fi|cyber|modern(?:e)?|metropolis|metropole|nightlife|city pop)\b/i;
const battle = /\b(battle|boss|combat|fight|guerre|war|assault|siege|duel|bataille)\b/i;
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function japaneseMusicProfile({ sourcePrompt, assetMeta, gameType, quickStartWorld }, usesGeneratedArt) {
  const prompt = normalize(sourcePrompt);
  const tags = Array.isArray(assetMeta?.tags) ? assetMeta.tags.map(normalize).join(' ') : '';
  const design = normalize(assetMeta?.design?.styleSummary || assetMeta?.design?.styleGuide?.styleSummary);
  const text = usesGeneratedArt ? [prompt,tags,design].join(' ') : '';
  const explicitAudio = /\b(music|soundtrack|musique|bande sonore|audio)\b/.test(prompt) && japanese.test(prompt);
  if (!japanese.test(text) && !(usesGeneratedArt && quickStartWorld === 'cherry-blossom') && !explicitAudio) return null;
  const setting = explicitAudio ? prompt : text;
  if (gameType === 'shooter' || battle.test(setting)) return 'japan-battle';
  if (futuristic.test(setting)) return 'japan-urban';
  return gameType === 'runner' ? 'japan-battle' : 'japan-traditional';
}
export function selectMusic({ themeKey, secondaryThemeKey, quickStartWorld, sourcePrompt, assetMeta, gameType }, usesGeneratedArt) {
  const regional = japaneseMusicProfile({sourcePrompt,assetMeta,gameType,quickStartWorld},usesGeneratedArt);
  if (regional) return regional;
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
