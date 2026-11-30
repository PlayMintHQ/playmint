import { useEffect, useState } from 'react';
import GameComponent from '../GameComponent';
import MobileControls from '../components/MobileControls';
import { buildMeleeFixture, MELEE_FIXTURE_SCENARIOS } from './meleeFixture';

export default function MeleePreview() {
  const [status, setStatus] = useState('loading');
  const [gameKey, setGameKey] = useState(0);
  const [scenario, setScenario] = useState('boxer');
  useEffect(() => {
    let active = true;
    buildMeleeFixture(scenario).then((config) => {
      if (!active) return;
      window.__GAME_LIVE_CONFIG = config;
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [scenario]);

  return (
    <main style={{ width: 'min(100% - 24px, 1100px)', margin: '16px auto' }}>
      <h1 className="pm-heading">Action Quest melee preview</h1>
      <p>
        Move with A/D, jump with Space, melee with E, and shoot with F. Touch controls are also available.
        The verified boxer uses the punch. The other test characters use the original slash.
      </p>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        Test character
        <select className="pm-input" value={scenario} onChange={(event) => {
          setStatus('loading');
          setScenario(event.target.value);
        }}>
          {Object.entries(MELEE_FIXTURE_SCENARIOS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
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
