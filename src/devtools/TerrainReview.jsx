import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';

const scenarios = {
  medieval: { gameName: 'Medieval Broken Bridges', gameType: 'platformer', themeKey: 'forest',
    sourcePrompt: 'Medieval forest passages with broken bridges and ravines', encounterRoster: { version: 1, artworkId: 'medieval-quest' } },
  jungle: { gameName: 'Jungle River Quest', gameType: 'platformer', themeKey: 'forest',
    sourcePrompt: 'Jungle adventure over deep rivers with forest ruins', encounterRoster: { version: 1, artworkId: 'medieval-quest' } },
  rooftop: { gameName: 'Neon Rooftop Quest', gameType: 'platformer', themeKey: 'city',
    sourcePrompt: 'Cyberpunk rooftop adventure across empty chasms' },
  volcanic: { gameName: 'Molten Run', gameType: 'runner', themeKey: 'lava', sourcePrompt: 'Runner across lava pits' },
  river: { gameName: 'Jungle River Runner', gameType: 'runner', themeKey: 'forest', sourcePrompt: 'Runner over deep rivers and canals' },
  endless: { gameName: 'Endless Space Walkways', gameType: 'runner', themeKey: 'space',
    sourcePrompt: 'Endless runner over empty chasms between space walkways' },
};
const difficulty = { easy: 2, normal: 5, hard: 8, ultra: 10 };

export default function TerrainReview() {
  const params = new URLSearchParams(location.search);
  const name = params.get('scenario');
  const tier = params.get('difficulty') || 'normal';
  if (!Object.hasOwn(scenarios, name)) {
    return (
      <main className="pm-shell" style={{ maxWidth: 660, margin: '48px auto', padding: 20 }}>
        <h1 className="pm-heading">Dynamic terrain review</h1>
        <p>Play local Quest and Runner scenarios with physical terrain gaps.</p>
        <ul>
          {Object.entries(scenarios).map(([id, game]) => <li key={id}><a href={`?scenario=${id}`}>{game.gameName}</a></li>)}
        </ul>
      </main>
    );
  }
  const game = scenarios[name];
  const options = game.gameType === 'platformer'
    ? { actionEnemyCount: 3, actionWalkSpeed: 420, actionGravity: 1500, actionJumpHeight: 650, actionProjectileEnabled: true }
    : { runSpeed: 350, jumpForce: 750, gravity: 1800, obstacleDelay: 1600, runnerFormat: name === 'endless' ? 'endless' : 'finite' };
  const config = applyNewGameSettings({ ...game, worldWidth: 3600, layoutSeed: name },
    { ...options, difficulty: Object.hasOwn(difficulty, tier) ? difficulty[tier] : difficulty.normal, levelCount: 3 });
  return <App storedReview={config} />;
}
