import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';

const medieval = { gameType: 'platformer', themeKey: 'forest', worldWidth: 2500,
  encounterRoster: { version: 1, artworkId: 'medieval-quest' } };
const questSettings = { actionEnemyCount: 2, actionWalkSpeed: 420, actionGravity: 1500,
  actionJumpHeight: 650, actionProjectileEnabled: true };
const demos = {
  dragon: {
    game: { ...medieval, gameName: 'Cinderwing at the Ruined Gate', layoutSeed: 'cinderwing',
      sourcePrompt: 'A knight crosses medieval castle ruins and jumps chasms to defeat a giant fire-breathing dragon.' },
    settings: questSettings,
    instructions: 'Defeat the regular enemies and enter the final arena. Watch for the orange fire-breath lines. Use melee or projectiles to defeat Cinderwing.',
  },
  robot: {
    game: { gameType: 'shooter', themeKey: 'city', worldWidth: 1000, worldHeight: 790,
      gameName: 'Cyberpunk Siege Automaton', sourcePrompt: 'A futuristic soldier fighting a giant combat robot in a neon cyberpunk city.',
      encounterRoster: { version: 1, artworkId: 'cyberpunk-arena' }, lootReview: true },
    settings: { shooterWaveCount: 3, shooterEnemiesPerWave: 2, shooterHazard: 'none', shooterEdge: 'wall' },
    instructions: 'Clear the waves to face the top-down Siege Automaton. Dodge marked firing lanes and move out of the pulse ring. Firing remains manual.',
  },
  sorcerer: {
    game: { ...medieval, gameName: 'The Hollow Magus', layoutSeed: 'hollow-magus',
      sourcePrompt: 'Explore a medieval forest and defeat the sorcerer guarding its ancient gate.' },
    settings: questSettings,
    instructions: 'Defeat the regular enemies to open the arena. When a violet rune appears, move away from the marked position before the spell lands.',
  },
  champion: {
    game: { ...medieval, gameName: 'The Iron Warden', layoutSeed: 'iron-warden',
      sourcePrompt: 'A medieval knight crosses forest ruins to defeat an armored champion.' },
    settings: questSettings,
    instructions: 'Open the arena and watch for the Warden’s charge lane and close-range strike. Attack during recovery.',
  },
};
const difficulty = { easy: 2, normal: 5, hard: 8, ultra: 10 };

export default function BossReview() {
  const params = new URLSearchParams(location.search);
  const name = params.get('mode');
  if (!Object.hasOwn(demos, name)) {
    return (
      <main className="pm-game-entry">
        <h1>Contextual boss gameplay review</h1>
        {Object.entries(demos).map(([id, demo]) => (
          <a className="pm-btn pm-btn-primary" href={`?mode=${id}`} key={id}>{demo.game.gameName}</a>
        ))}
      </main>
    );
  }
  const { game, settings, instructions } = demos[name];
  const tier = params.get('difficulty') || 'normal';
  const levelCount = params.get('campaign') === 'full' ? 3 : 1;
  const config = applyNewGameSettings(game, {
    ...settings,
    difficulty: Object.hasOwn(difficulty, tier) ? difficulty[tier] : difficulty.normal,
    levelCount,
    ...(name === 'robot' && levelCount === 1 ? { shooterWaveCount: 1 } : {}),
  });
  return <App storedReview={config} reviewInstructions={instructions} />;
}
