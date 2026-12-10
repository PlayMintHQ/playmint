import { usesRooftopArt } from './advanced/rooftop.js';

export const MAX_LEVELS = 3;
export const NORMAL_DIFFICULTY = 5;

export function healthPreset(difficulty) {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 10) difficulty = NORMAL_DIFFICULTY;
  if (difficulty <= 3) return { label: 'Easy', hearts: 5 };
  if (difficulty <= 6) return { label: 'Normal', hearts: 3 };
  if (difficulty <= 8) return { label: 'Hard', hearts: 2 };
  return { label: 'Ultra Hard', hearts: 1 };
}

export function creationProgression(gameType, overrides = {}) {
  const finite = gameType === 'runner' && overrides.runnerFormat === 'finite';
  if (!finite && gameType !== 'platformer' && gameType !== 'shooter') return { levels: 0 };
  const levels = overrides.levelCount;
  return { levels: Number.isInteger(levels) && levels >= 1 && levels <= MAX_LEVELS ? levels : MAX_LEVELS };
}

export function createRunProgress(config) {
  const campaign = config.progression?.levels ?? (usesRooftopArt(config) ? MAX_LEVELS : 0);
  const hasCampaign = Number.isInteger(campaign) && campaign >= 1 && campaign <= MAX_LEVELS;
  const { gameType } = config;
  const combat = gameType === 'platformer' || gameType === 'shooter';
  const maxHearts = combat ? (Number.isInteger(config.playerHearts) ? Math.min(10,Math.max(1,config.playerHearts)) : healthPreset(config.difficulty).hearts) : 0;
  const waves = arenaWaveCount(config, hasCampaign ? campaign : 0);
  return {
    stage: 1,
    levels: hasCampaign ? Math.min(campaign, gameType === 'shooter' ? waves : MAX_LEVELS) : 0,
    bossEnabled: combat && hasCampaign && config.bossEnabled !== false && config.progression?.bossEnabled !== false,
    maxHearts,
    hearts: maxHearts,
  };
}

// Older rooftop links can have a smaller wave budget than their campaign.
// Every selected stage needs an encounter before it can be cleared.
export function arenaWaveCount(config, levels) {
  return Math.max(1, config.shooterWaveCount || 5, usesRooftopArt(config) ? levels : 0);
}

// Existing wave count is the total. Every stage gets at least one wave.
export function stageWaveLimit(stage, levels, waves) {
  return Math.ceil(stage * waves / levels);
}

export function bossProfile(gameType, difficulty) {
  const index = [5, 3, 2, 1].indexOf(healthPreset(difficulty).hearts);
  if (gameType === 'shooter') return {
    health: [14, 20, 24, 28][index],
    cooldown: [2500, 2050, 1800, 1550][index],
    windup: [950, 800, 700, 650][index],
    spread: [1, 3, 3, 5][index],
  };
  return { health: [6, 9, 12, 15][index], cooldown: [1350, 1100, 950, 800][index], windup: [850, 700, 650, 600][index] };
}

export function stageRandom(seed, stage) {
  let state = stage;
  for (const char of String(seed)) state = Math.imul(state, 31) + char.charCodeAt(0) | 0;
  return () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  };
}

export function campaignLayout(layout,config,stage){
 if(!Array.isArray(layout)||stage<=1)return layout;
 const random=stageRandom(config.sourcePrompt||config.gameName||'quest',stage);
 return layout.map((p,i)=>({...p,hasEnemy:i>0&&i<layout.length-1&&random()<Math.min(.8,.3+stage*.15)}));
}
export function runnerFinishDistance(stage){return 9000+Math.max(0,stage-1)*2500;}
