import { useEffect, useState } from 'react';
import GameComponent from '../GameComponent';
import MobileControls from '../components/MobileControls';
import { buildMeleeFixture } from './meleeFixture';

export default function MeleePreview() {
  const [status, setStatus] = useState('loading');
  const [gameKey, setGameKey] = useState(0);
  useEffect(() => {
    let active = true;
    buildMeleeFixture().then((config) => {
      if (!active) return;
      window.__GAME_LIVE_CONFIG = config;
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, []);

  return (
    <main style={{ width: 'min(100% - 24px, 1100px)', margin: '16px auto' }}>
      <h1 className="pm-heading">Action Quest melee preview</h1>
      <p>
        Unarmed test hero. Move with A/D, jump with Space, melee with E, and shoot with F.
        Touch controls are also available.
      </p>
      {status === 'error' && <p role="alert">The local preview artwork could not load.</p>}
      {status === 'loading' && <p role="status">Loading preview…</p>}
      {status === 'ready' && (
        <>
          <div style={{ position: 'relative', height: 'clamp(290px, 67dvh, 640px)' }}>
            <MobileControls gameType="platformer" themeKey="forest" projectilesEnabled />
            <GameComponent key={gameKey} isFullscreen={false} />
          </div>
          <button type="button" className="pm-btn pm-btn-outline" style={{ marginTop: 12 }} onClick={() => setGameKey((key) => key + 1)}>
            Restart preview
          </button>
        </>
      )}
    </main>
  );
}
