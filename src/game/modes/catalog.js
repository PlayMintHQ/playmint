// Public links, creator presets and serialized Phaser configs use different IDs.
// Keep these translations at the boundary. Catalog membership alone never enables play.
export const gameModes = [
  { id: 'runner', key: 'standard', gameType: 'runner', label: 'Runner', view: 'side', quickStartView: 'runner',
    playable: true, desc: 'Dodge obstacles and keep moving.', art: '/assets/beta/mode-art-runner.webp' },
  { id: 'action-quest', key: 'action_quest', gameType: 'platformer', label: 'Action Quest', view: 'side', quickStartView: 'side',
    playable: true, desc: 'Explore platforms and fight enemies.', art: '/assets/beta/mode-art-action-quest.webp' },
  { id: 'shooter-arena', key: 'shooter_arena', gameType: 'shooter', label: 'Shooter Arena', view: 'topdown', quickStartView: 'topdown',
    playable: true, desc: 'Survive waves in a top-down arena.', art: '/assets/beta/mode-art-shooter-arena.webp' },
  { id: 'rpg-lite', key: 'rpg_lite', gameType: 'rpg', label: 'RPG Lite', view: 'topdown', quickStartView: 'topdown', playable: true, desc: 'Explore, accept quests, collect relics and defeat a boss.', art: '/assets/beta/soon-rpg.webp' },
  { id: 'football-lite', label: 'Football Lite', view: 'topdown', playable: false },
  { id: 'fighting-arena', label: 'Fighting Arena', view: 'side', playable: false },
  { id: 'racing-rush', label: 'Racing Rush', view: 'topdown', playable: false },
];

export const playableModes = gameModes.filter(mode => mode.playable);

export function findGameMode(value) {
  if (typeof value !== 'string' || !value) return undefined;
  return gameModes.find(mode => [mode.id, mode.key, mode.gameType].includes(value));
}

export function requirePlayableMode(value) {
  const mode = findGameMode(value);
  if (!mode?.playable) throw new RangeError('This game mode is unavailable. Choose a playable mode.');
  return mode;
}

export const modeLabel = value => findGameMode(value)?.label || 'Game';
