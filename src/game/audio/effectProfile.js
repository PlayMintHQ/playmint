// All variations address a clip in the licensed bank. Pitch is separate from the music choice.
const aliases = {
  heal: ['pickup', 1.28], ward: ['projectileImpact', 0.78], upgrade: ['waveComplete', 1.12],
  ember: ['questShot', 0.83], blade: ['melee', 1.22], plasma: ['arenaShot', 0.76],
  spread: ['arenaShot', 1.19], sentinelCharge: ['waveComplete', 0.66], sentinelPulse: ['collision', 0.72],
};
const materialRate = { ice: 1.14, forest: 0.94, desert: 0.89, volcanic: 0.82, futuristic: 1.12, fantasy: 0.96, japan: 1.04 };
const materialCues = new Set(['jump','landing','melee','punch','questShot','arenaShot','projectileImpact','pickup']);

export function resolveEffectCue(cue, world) {
  const [clip, rate] = aliases[cue] || [cue, 1];
  return { cue: clip, rate: rate * (materialCues.has(clip) ? materialRate[world] || 1 : 1) };
}
