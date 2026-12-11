// Fixed local categories. The text selects sounds only; it never edits game settings.
const worlds = [
  ['japan', /\b(japan(?:ese)?|japon(?:ais\w*)?|tokyo|kyoto|edo|sakura|samoura[iy]s?|samurai|shogun|shamisen|taiko|torii|shinobi)\b/],
  ['ice', /\b(ice|icy|glacier\w*|glac[eé]\w*|winter|hiver\w*|snow\w*|neig\w*|enneig\w*|frost\w*|frozen|blizzard|arctic|banquise)\b/],
  ['forest', /\b(forest\w*|foret\w*|jungle|bois|sous-bois|woodland|rainforest|mushroom|sylve)\b/],
  ['desert', /\b(desert\w*|dunes?|oasis|sandstone|sahara|sahel|sable|sandstorm|nomad\w*)\b/],
  ['volcanic', /\b(lava|lave|volcan\w*|magma|inferno|fournaise)\b/],
  ['futuristic', /\b(space|espace|spatia\w*|orbita\w*|neon|cyber\w*|futur\w*|sci[ -]?fi|spaceship|robot\w*|galax\w*|electroni\w*)\b/],
  ['fantasy', /\b(fantasy|fantasti\w*|medieval\w*|castle|chateau|feeri\w*|enchante\w*|pirate\w*|ruins?|ruines?|sorcier\w*|magical)\b/],
];
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const calm = /\b(calm\w*|paisible\w*|serein\w*|douce?|relax\w*|peaceful|gentle|tranquil\w*|zen|contemplati\w*|apais\w*)\b/;
const intense = /\b(intens\w*|epic\w*|epiqu\w*|frantic|freneti\w*|battle|bataille|boss|combat|assault|assaut|energeti\w*|energiqu\w*)\b/;
const tech = /\b(cyber\w*|urban\w*|urbain\w*|neon|futur\w*|modern\w*|electroni\w*)\b/;
const quickWorlds = {
  'cherry-blossom': 'japan', 'pirate-cove': 'fantasy', 'sky-castle': 'fantasy',
  'sunken-temple': 'fantasy', 'haunted-graveyard': 'fantasy', 'mushroom-village': 'forest',
  'desert-outpost': 'desert', 'desert-giants': 'desert', 'african-future': 'desert',
  'steampunk-factory': 'futuristic', 'toxic-factory': 'futuristic', 'cyber-rooftop': 'futuristic',
};
const themeWorlds = { ice: 'ice', forest: 'forest', lava: 'volcanic', city: 'futuristic', space: 'futuristic' };

function setting(text) {
  // A named setting wins over its genre adjectives, e.g. a fantasy forest or a cyberpunk Tokyo.
  return worlds.find(([, pattern]) => pattern.test(text))?.[0];
}

export function selectSoundscape(config) {
  const prompt = normalize(config.sourcePrompt);
  const direction = prompt.match(/\b(?:musique|music|soundtrack|ambiance|bande[ -]son(?:ore)?|atmosphere|mood)\b([^.,;!?\n]{0,80})/)?.[1] || '';
  const tags = Array.isArray(config.assetMeta?.tags) ? config.assetMeta.tags.join(' ') : '';
  const look = config.gameType === 'platformer' && !config.gameId && !config.dynamicAssetUrls && config.themeKey === 'ice'
    ? { gue: 'forest', braises: 'fantasy', encre: 'forest', village: 'ice', boreal: 'ice' }[config.questLook] : null;
  const world = setting(direction) || look || quickWorlds[config.quickStartWorld] || setting(prompt) ||
    setting(normalize(tags)) || setting(normalize(config.gameName)) ||
    themeWorlds[config.themeKey] || themeWorlds[config.secondaryThemeKey] || 'neutral';
  const moodText = calm.test(direction) || intense.test(direction) ? direction : prompt;
  const mood = calm.test(moodText) ? 'calm' : intense.test(moodText) ? 'intense' : 'normal';
  let track = world;
  if (world === 'japan') {
    if (mood === 'intense' || (config.gameType === 'shooter' && mood !== 'calm')) track = 'japan-battle';
    else track = tech.test(prompt) ? 'japan-urban' : 'japan-traditional';
  } else if (intense.test(direction) && !setting(direction) && mood === 'intense') {
    track = 'combat';
  } else if (world === 'neutral' && (mood === 'intense' || config.gameType === 'shooter')) {
    track = mood === 'calm' ? 'fantasy' : 'combat';
  }
  if (/\b(sans musique|no music|without music)\b/.test(prompt)) track = null;
  return { track, world, mood };
}

export const TRACK_NAMES = {
  neutral: 'Stage 2', fantasy: 'A Place I Call Home', forest: 'Peaceful Days',
  futuristic: 'Project Utopia', ice: 'Peaceful Theme', desert: 'Head in the Sand',
  volcanic: 'Level 3', combat: 'Level 2', 'japan-traditional': 'Japon · Tradition',
  'japan-urban': 'Japon · Urbain', 'japan-battle': 'Japon · Bataille',
};
