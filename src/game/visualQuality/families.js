export const families = {
  retro: 'Retro Enhanced',
  illustrated: 'Illustrated Premium',
  cinematic: 'Cinematic Premium',
};

export function resolveFamily(choice, prompt = '') {
  if (Object.hasOwn(families, choice)) return choice;
  const text = prompt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const [family, label] of Object.entries(families)) {
    if (text.includes(label.toLowerCase())) return family;
  }
  if (/cinematic premium|cinematique|semi[- ]?realis|photorealis/.test(text)) return 'cinematic';
  if (/illustrated premium|illustr[ae]|non[- ]?pixel|hand[- ]?paint|peint a la main|aquarelle/.test(text)) return 'illustrated';
  if (/retro|16[- ]?bit|snes|pixel/.test(text)) return 'retro';
  if (/cinematic|film noir|cinema/.test(text)) return 'cinematic';
  return 'retro';
}

export function cachedFamily(entry) {
  const d = entry.assetMeta?.visualQuality?.direction;
  return d?.family || (d?.style === 'premium painted illustration' ? 'illustrated' : entry.config?.artFamily || 'retro');
}

export function paintedDirection(direction) {
  return direction?.family === 'illustrated' || direction?.family === 'cinematic' ||
    direction?.style === 'premium painted illustration';
}
