import {actorSheetId} from './actorLibrary.js';

// The built-in fallback for this authored Quick Start. An existing art entry
// (including a shared one waiting for restore) owns its own textures.
export function needsRooftopArt(config) {
  return config.gameType === 'shooter' && config.quickStartWorld === 'cyber-rooftop'
    && !config.gameId && !config.preloadedImages && config.visualProfile !== 'advanced';
}

export function usesRooftopArt(config) {
  return config?.assetMeta?.artSet === 'cyber-rooftop-v1';
}

export const rooftopSlots = {
  background_far: 'rooftop-deck', surround: 'rooftop-district',
  cover: 'rooftop-turbine', obstacle: 'rooftop-relay',
  player: 'rooftop-player', enemy: 'rooftop-drone', heavy: 'rooftop-tank', boss: 'rooftop-boss',
  projectile: 'pulse', collectible: 'coin'
};

export function rooftopBriefSlots(brief) {
  const {heavy, ...slots} = rooftopSlots;
  const named = {drone:slots.enemy,tank:heavy,robot:'rooftop-robot'};
  return {
    ...slots,
    player:actorSheetId(brief.player,'top','rooftop','player') || named[brief.player] || brief.player+'-top',
    enemy:named[brief.enemy] || brief.enemy+'-top',
    collectible:brief.collectible, mote:'mote'
  };
}

export const rooftopMetadata = {
  artSet:'cyber-rooftop-v1', bossDesign:{name:'District Command Tank'}
};
