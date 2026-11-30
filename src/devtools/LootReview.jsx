import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';

const demos = {
  quest: {
    game: { gameType: 'platformer', gameName: 'Medieval Loot Quest', themeKey: 'forest',
      sourcePrompt: 'Medieval jungle ruins across deep rivers', layoutSeed: 'medieval',
      worldWidth: 3600, loot: { version: 1, healthChance: 1, weaponChance: 0.26 },
      encounterRoster: { version: 1, artworkId: 'medieval-quest' } },
    settings: { actionEnemyCount: 3, actionWalkSpeed: 420, actionGravity: 1500, actionJumpHeight: 650, actionProjectileEnabled: true },
    instructions: 'Pick up the strike upgrade and shield on the path. Defeat enemies while missing a heart to see a healing drop.',
  },
  arena: {
    game: { gameType: 'shooter', gameName: 'Cyberpunk Loot Arena', themeKey: 'city',
      worldWidth: 1120, worldHeight: 900, loot: { version: 1, healthChance: 0.55 },
      encounterRoster: { version: 1, artworkId: 'cyberpunk-arena' } },
    settings: { shooterWaveCount: 3, shooterEnemiesPerWave: 3, shooterEdge: 'wall', shooterHazard: 'none' },
    instructions: 'Triple Shot is on the left, Rapid Fire on the right, and Piercing Shot above right. The shield is above and the heart below. Fire manually.',
  },
  runner: {
    game: { gameType: 'runner', gameName: 'Molten Loot Run', themeKey: 'lava', sourcePrompt: 'Runner across lava pits' },
    settings: { runSpeed: 350, jumpForce: 750, gravity: 1800, obstacleDelay: 1600, runnerFormat: 'finite' },
    instructions: 'Jump for the gem. A magnet, shield, and Double Score follow on the opening stretch before the lava pits.',
  },
};

export default function LootReview() {
  const name = new URLSearchParams(location.search).get('mode');
  if (!Object.hasOwn(demos, name)) {
    return (
      <main className="pm-game-entry">
        <h1>Loot and power-ups review</h1>
        {Object.entries(demos).map(([id, demo]) => (
          <a className="pm-btn pm-btn-primary" href={`?mode=${id}`} key={id}>{demo.game.gameName}</a>
        ))}
      </main>
    );
  }
  const { game, settings, instructions } = demos[name];
  const config = applyNewGameSettings({ ...game, lootReview: true }, { ...settings, difficulty: 5, levelCount: 3 });
  return <App storedReview={config} reviewInstructions={instructions} />;
}
