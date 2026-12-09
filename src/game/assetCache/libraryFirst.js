// Catalog of imported, engine-compatible theme packs. Sources and licenses:
// public/assets/themes/ASSETS.md. No live third-party requests or hotlinks.
// Only simple world prompts qualify; custom subjects/styles remain AI work.
const THEMES = {
  ice: ['ice', 'snow', 'winter', 'glace', 'neige', 'hiver'],
  lava: ['lava', 'lave'],
  forest: ['forest', 'foret'],
  city: ['city', 'ville'],
  space: ['space', 'espace']
};
const GENERIC = new Set(('a an the in on through across of with game runner run running action quest platformer platform shooter arena play create make set world un une le la les dans en sur de du des jeu course courir avec action quete plateforme tir arene creer monde').split(' '));
const MODES = new Set(['runner', 'platformer', 'shooter']);
const words = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().split(/[^a-z0-9]+/).filter(Boolean);

export function selectBundledLibrary({ config, userPrompt, qualityMode = false }) {
  if (qualityMode || !MODES.has(config?.gameType)) return null;
  const aliases = THEMES[config?.themeKey];
  if (!Array.isArray(aliases)) return null;
  const tokens = words(userPrompt);
  if (!tokens.length || !tokens.some((token) => aliases.includes(token))) return null;
  // A curated gameplay-entity asset can complement the theme without AI.
  // Only the Runner spider sprite is stocked in this first catalog revision.
  const spiderWords = new Set(['spider', 'spiders', 'araignee', 'araignees']);
  const entity = config.gameType === 'runner' && tokens.some(t => spiderWords.has(t)) ? 'spider' : null;
  if (!tokens.every(token => aliases.includes(token) || GENERIC.has(token) ||
      (entity && spiderWords.has(token)))) return null;
  return { id: 'bundled:' + config.themeKey + (entity ? ':' + entity : ''),
    themeKey: config.themeKey, source: 'bundled-library', ...(entity ? { entity } : {}) };
}

// The shared server index can provide an exact prompt hit before a paid matcher.
// Same schema, prompt key (includes quality tier), mode, and no derived edits.
export function sharedExactCards(cards, { promptKey, schemaVersion, gameType }) {
  if (!promptKey || !gameType || !Array.isArray(cards)) return [];
  return cards.filter((card) =>
    card?.id && card.promptKey === promptKey && card.schemaVersion === schemaVersion &&
    card.config?.gameType === gameType && !card.derivedFrom && !card.assetMeta?.derivedFrom &&
    !card.assetMeta?.procedural
  ).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
