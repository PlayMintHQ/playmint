import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';
import { makeArtDirection } from '../game/visualQuality/direction.js';
import { localDesign } from '../game/assetPipeline/promptDesigner';

const demos = {
  quest: {
    title: 'Ruins of the River Gate',
    game: { gameType: 'platformer', themeKey: 'forest', worldWidth: 3400,
      sourcePrompt: 'A knight exploring a medieval forest with rivers, mossy stone platforms, and an ancient gate.',
      encounterRoster: { version: 1, artworkId: 'medieval-quest' } },
    kit: 'medieval-quest-v1',
    settings: { actionEnemyCount: 6, actionWalkSpeed: 420, actionGravity: 1500, actionJumpHeight: 650, actionProjectileEnabled: true },
    focus: 'Compare the knight, swordsman, archer, armored guard, and the walkable stone edges around the river.',
  },
  arena: {
    title: 'Neon Foundry Arena',
    game: { gameType: 'shooter', themeKey: 'city', worldWidth: 1000, worldHeight: 790,
      sourcePrompt: 'A cyberpunk operative fights a combat robot in a neon foundry with dark alloy floors.',
      encounterRoster: { version: 1, artworkId: 'cyberpunk-arena' } },
    kit: 'cyberpunk-arena-v1',
    settings: { shooterWaveCount: 3, shooterEnemiesPerWave: 4, shooterHazard: 'none', shooterEdge: 'wall' },
    focus: 'Compare the operative, drone and heavy unit at their normal gameplay scale. The arena layout and manual controls are shared.',
  },
  runner: {
    title: 'Ember Rift Run',
    game: { gameType: 'runner', themeKey: 'lava', sourcePrompt: 'A finite Runner with basalt ledges, molten rivers and lava pits.' },
    settings: { runnerFormat: 'finite', runSpeed: 350, jumpForce: 750, gravity: 1800, obstacleDelay: 1600 },
    focus: 'Jump across the physical lava gaps. Compare the basalt lips and the lava surface at the same collision boundaries.',
  },
};

export default function VisualQualityReview({ playMode = null }) {
  const params = new URLSearchParams(location.search);
  const name = playMode || params.get('mode');
  const look = playMode ? 'after' : params.get('look');
  if (!Object.hasOwn(demos, name) || !['before', 'after'].includes(look)) {
    return (
      <main className="pm-game-entry vq-review">
        <h1>PlayMint Visual Quality Review</h1>
        {Object.entries(demos).map(([id, demo]) => (
          <section key={id}>
            <h2>{demo.title}</h2>
            <p>{demo.focus}</p>
            <div className="vq-review-links">
              <a className="pm-btn" href={`?mode=${id}&look=before`}>Before</a>
              <a className="pm-btn pm-btn-primary" href={`?mode=${id}&look=after`}>After</a>
            </div>
          </section>
        ))}
      </main>
    );
  }
  const { title, game, settings, kit, focus } = demos[name];
  const direction = makeArtDirection(game, localDesign({ ...game, userPrompt: game.sourcePrompt }));
  const art = look === 'after' ? { visualFixture: kit, assetMeta: { visualQuality: { version: 1, direction } } } : {};
  const config = applyNewGameSettings({ ...game, ...art, layoutSeed: `quality-review-${name}`, gameName: title },
    { ...settings, difficulty: 5, levelCount: 3 });
  return <App storedReview={config} reviewInstructions={playMode ? null : `${look === 'after' ? 'After' : 'Before'}. ${focus}`} />;
}
