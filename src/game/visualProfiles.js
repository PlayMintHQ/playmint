// Product visual profiles, distinct from subscription plans and legacy debug modes.
export const VISUAL_PROFILES = Object.freeze([
  { id: 'standard', title: 'Standard', description: 'Original PlayMint pixel art. Cache-first generation.', available: true },
  { id: 'advanced', title: 'Advanced', description: 'More detailed scenery and enemies, using targeted Gemini upgrades.', available: true },
  { id: 'premium', title: 'Premium', description: 'Bespoke worlds, characters, enemies and animations.', available: false }
]);
export const ADVANCED_CACHE_REV = 'adv1';
const UPGRADED_SLOTS = new Set(['background_far', 'enemy']);
// Only use the explicitly requested profile. Legacy q1/q2 are not product profiles.
export function visualCacheTier(profile, legacyTier = 'q0') {
  return profile === 'advanced' ? ADVANCED_CACHE_REV : profile === 'standard' ? 'q0' : legacyTier;
}
export function entryCacheTier(entry) {
  const match = /^v1\|[^|]+\|([^|]+)\|/.exec(entry?.promptKey || '');
  if (match) return match[1];
  // Legacy entries without a prompt key have no reliable tier. Do not mix them into higher quality.
  return null;
}
export function sameVisualCacheTier(entry, requestedTier) {
  const tier = entryCacheTier(entry);
  return tier === requestedTier || (tier === null && requestedTier === 'q0' && entry?.config?.visualProfile !== 'advanced' && entry?.assetMeta?.visualProfile !== 'advanced');
}
export function advancedModelForSlot(profile, slot, currentModel, liteModel, upgradedModel) {
  return profile === 'advanced' && UPGRADED_SLOTS.has(slot) && currentModel === liteModel
    ? upgradedModel : currentModel;
}

export const ADVANCED_IMAGE_MODEL = 'gemini-3.1-flash-image';
export const ADVANCED_UPGRADE_SLOTS = ['background_far', 'enemy'];
export function hasAdvancedArt(slots) {
  return ADVANCED_UPGRADE_SLOTS.every(slot => slots?.[slot]?.model === ADVANCED_IMAGE_MODEL && !slots[slot].dropped);
}
