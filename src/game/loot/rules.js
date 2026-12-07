import { healthPreset } from '../progression.js';

export const items = Object.freeze({
  chest: { label: 'Treasure Chest', glyph: '▣', modes: ['runner','platformer','shooter'] },
  heart: { label: 'Heal', glyph: '♥', modes: ['platformer', 'shooter'] },
  shield: { label: 'Shield', glyph: '◇', modes: ['platformer', 'shooter', 'runner'] },
  melee: { label: 'Power Sword · double melee damage', glyph: '⚔', slot: 'weapon', ms: 15000, modes: ['platformer'] },
  power_fire: { localArt: true, label: 'Fireball', glyph: '🔥', slot: 'projectile', ms: 20000, modes: ['platformer','shooter','runner'] },
  power_ice: { localArt: true, label: 'Ice shard', glyph: '❄', slot: 'projectile', ms: 20000, modes: ['platformer','shooter','runner'] },
  power_lightning: { localArt: true, label: 'Lightning', glyph: 'ϟ', slot: 'projectile', ms: 20000, modes: ['platformer','shooter','runner'] },
  power_poison: { localArt:true,label:'Poison',glyph:'☠',slot:'projectile',ms:20000,modes:['platformer','shooter','runner'] },
  power_wind: { localArt:true,label:'Wind',glyph:'≋',slot:'projectile',ms:20000,modes:['platformer','shooter','runner'] },
  power_energy: { localArt:true,label:'Energy',glyph:'✦',slot:'projectile',ms:20000,modes:['platformer','shooter','runner'] },
  triple: { label: 'Triple Shot', glyph: 'Ⅲ', slot: 'weapon', ms: 12000, modes: ['shooter'] },
  rapid: { label: 'Rapid Fire', glyph: '»', slot: 'weapon', ms: 15000, modes: ['shooter'] },
  pierce: { label: 'Piercing Shot', glyph: '➤', slot: 'weapon', ms: 10000, modes: ['shooter'] },
  gem: { label: 'Gem', glyph: '♦', modes: ['runner'] },
  magnet: { label: 'Magnet', glyph: '∪', slot: 'magnet', ms: 8000, modes: ['runner'] },
  double: { label: 'Double Score', glyph: '×', slot: 'double', ms: 10000, modes: ['runner'] },
});

export const lootDefaults = {
  healthChance: 0.10,
  weaponChance: 0.05,
  shieldChance: 0.035,
  runnerChance: 0.29,
  lifetime: 10000,
};
const rewardWeight = { Easy: 1.16, Normal: 1, Hard: 0.82, 'Ultra Hard': 0.58 };
const arenaWeapons = ['triple', 'rapid', 'pierce'];
const runnerRewards = ['gem', 'gem', 'magnet', 'shield', 'double'];

export function lootRules(config) {
  if (config.loot?.version !== 1) return null;
  const override = config.loot;
  const policy = { ...lootDefaults };
  for (const key of ['healthChance', 'weaponChance', 'shieldChance', 'runnerChance']) {
    if (Number.isFinite(override[key])) policy[key] = Math.max(0, Math.min(1, override[key]));
  }
  if (Number.isFinite(override.lifetime)) policy.lifetime = Math.max(5000, Math.min(15000, override.lifetime));
  return policy;
}

export function enemyReward({ config, progress, shield, policy, elite, random }) {
  const scale = rewardWeight[healthPreset(config.difficulty).label] * (elite ? 1.3 : 1);
  const heal = progress.hearts > 0 && progress.hearts < progress.maxHearts ? policy.healthChance * scale : 0;
  const ward = shield ? 0 : policy.shieldChance * scale;
  const weapon = policy.weaponChance * scale;
  const sample = random();
  if (sample < heal) return 'heart';
  if (sample < heal + ward) return 'shield';
  if (sample >= heal + ward + weapon) return null;
  if(['platformer','shooter'].includes(config.gameType)&&config.projectilePowersEnabled===true){const choices=[...(config.gameType==='platformer'?['melee']:arenaWeapons),'power_fire','power_ice','power_lightning','power_poison','power_wind','power_energy'];return choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];}
  return config.gameType === 'platformer' ? 'melee' : arenaWeapons[Math.floor(random() * arenaWeapons.length)];
}

export function runnerReward(policy, random, shield, powers=false) {
  if (random() >= policy.runnerChance) return null;
  const pool=powers?[...runnerRewards,'power_fire','power_ice','power_lightning','power_poison','power_wind','power_energy']:runnerRewards;
  const reward = pool[Math.min(pool.length-1,Math.floor(random() * pool.length))];
  return reward === 'shield' && shield ? 'gem' : reward;
}

export function setEffect(state, type) {
  if (type === 'shield') {
    state.shield = true;
    return;
  }
  const { slot, ms } = items[type];
  state.effects[slot] = { type, ms };
}

export function ageEffects(state, delta) {
  const expired = [];
  for (const [slot, effect] of Object.entries(state.effects)) {
    effect.ms -= delta;
    if (effect.ms <= 0) {
      expired.push(effect.type);
      delete state.effects[slot];
    }
  }
  return expired;
}

export function lootHud(state) {
  const active = Object.values(state.effects).map(({ type, ms }) => ({
    type, seconds: Math.ceil(ms / 1000),
  }));
  if (state.shield) active.unshift({ type: 'shield', seconds: null });
  return active;
}
