import App from '../App';

const difficulties = { easy: 2, normal: 5, hard: 8, ultra: 10 };

export default function EnemyReview() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const tier = params.get('difficulty') || 'normal';
  if (!['quest', 'arena'].includes(mode)) {
    return (
      <main className="pm-shell" style={{ maxWidth: 660, margin: '48px auto', padding: 20 }}>
        <h1 className="pm-heading">PlayMint enemy combat review</h1>
        <p>Play either three-stage scenario with local artwork. The original Guardian and Arena Champion are still the final bosses.</p>
        {Object.keys(difficulties).map((difficulty) => (
          <section key={difficulty} style={{ marginBlock: 24 }}>
            <h2 style={{ textTransform: 'capitalize' }}>{difficulty}</h2>
            <a className="pm-btn pm-btn-outline" href={`?mode=quest&difficulty=${difficulty}`}>Medieval Action Quest</a>{' '}
            <a className="pm-btn pm-btn-outline" href={`?mode=arena&difficulty=${difficulty}`}>Cyberpunk Shooter Arena</a>
          </section>
        ))}
      </main>
    );
  }

  const quest = mode === 'quest';
  const game = quest ? {
    gameType: 'platformer', gameName: 'Medieval Action Quest', themeKey: 'forest',
    worldWidth: 2600, questEncounters: { version: 1 }, actionEnemyCount: 3, actionProjectileEnabled: true,
    actionWalkSpeed: 420, actionJumpHeight: 600, actionGravity: 1500,
  } : {
    gameType: 'shooter', gameName: 'Cyberpunk Shooter Arena', themeKey: 'city',
    worldWidth: 1120, worldHeight: 900, shooterWaveCount: 3, shooterEnemiesPerWave: 3,
    shooterEdge: 'wall', shooterHazard: 'none', shooterEnemySpeed: 105, shooterMoveSpeed: 260,
  };
  return <App storedReview={{
    ...game,
    difficulty: Object.hasOwn(difficulties, tier) ? difficulties[tier] : difficulties.normal,
    progression: { levels: 3 },
    encounterRoster: { version: 1, artworkId: quest ? 'medieval-quest' : 'cyberpunk-arena' },
  }} />;
}
