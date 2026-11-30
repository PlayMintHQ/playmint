import { useEffect, useState } from 'react';
import App from '../App';
import { getGameById } from '../game/assetCache';
import { creationProgression, NORMAL_DIFFICULTY } from '../game/progression';

// A completed, public Quick Start art set from the shared top-down pool.
const ART_ID = '943fcc96-6478-4941-b417-793551910dff';

export default function AudioArenaReview() {
  const [game, setGame] = useState();

  useEffect(() => {
    let active = true;
    getGameById(ART_ID).then((record) => {
      if (!active) return;
      const { config, preloadedImages, assetMeta } = record || {};
      const complete = config?.gameType === 'shooter' &&
        preloadedImages?.background_far && preloadedImages.player && preloadedImages.enemy;
      setGame(complete ? { ...config, preloadedImages, assetMeta } : null);
    }).catch(() => {
      if (active) setGame(null);
    });
    return () => { active = false; };
  }, []);

  if (game) {
    const campaign = new URLSearchParams(window.location.search).get('campaign') === '1';
    return <App storedReview={campaign
      ? { ...game, difficulty: NORMAL_DIFFICULTY, progression: creationProgression('shooter') }
      : game} />;
  }

  return (
    <main style={{ maxWidth: 560, margin: '40px auto', padding: 16 }}>
      <h1 className="pm-heading">Shooter Arena audio review</h1>
      {game === null ? (
        <>
          <p role="alert">The saved Ancient Ruins Assault artwork is unavailable.</p>
          <a href="/" className="pm-btn pm-btn-outline">Back to PlayMint</a>
        </>
      ) : <p role="status">Loading the saved Ancient Ruins Assault game…</p>}
    </main>
  );
}
