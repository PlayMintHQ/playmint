import { useEffect, useState } from 'react';
import { IconCheck, IconPlay } from './Icons';
import { QUICK_START_WORLDS, viewForMode } from '../game/quickStart';
import { publicUrl } from '../game/assetCache/serverBackend';

function QuickStartArtwork({ world }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let current = true;
    publicUrl(`games/${world.baseArtId}/background_far.png`).then((src) => {
      if (current) setUrl(src);
    });
    return () => { current = false; };
  }, [world.baseArtId]);

  return url ? <img src={url} alt="" loading="lazy" onError={() => setUrl('')} /> : null;
}

export default function QuickStartPicker({ mode, onPlay, premium = false }) {
  const [choice, setChoice] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const worlds = (mode ? QUICK_START_WORLDS[viewForMode(mode)] : []).filter((world) => world.baseArtId);
  const selected = worlds.find((world) => world.id === choice);
  const firstWorlds = worlds.slice(0, 3);
  const visible = showAll ? worlds : selected && !firstWorlds.includes(selected)
    ? [...firstWorlds.slice(0, 2), selected]
    : firstWorlds;

  return (
    <section className="pm-beta-quick-start" aria-labelledby="pm-beta-quick-start">
      <div className="pm-beta-section-heading">
        <h2 id="pm-beta-quick-start"><IconPlay /> Quick Start</h2>
        {worlds.length > 0 && (
          <button className="pm-beta-auto" type="button" aria-pressed={!selected} onClick={() => setChoice(null)}>Random world</button>
        )}
      </div>
      {visible.length > 0 && (
        <div className="pm-beta-quick-worlds" role="group" aria-label="Quick Start worlds">
          {visible.map((world) => (
            <button className="pm-beta-quick-world" key={world.id} type="button" aria-pressed={world === selected}
              onClick={() => setChoice(world.id)}>
              <span className="pm-beta-quick-art"><QuickStartArtwork world={world} /></span>
              {world === selected && <span className="pm-beta-mode-check"><IconCheck /></span>}
              <span>{world.label}</span>
            </button>
          ))}
        </div>
      )}
      {worlds.length > 3 && (
        <button className="pm-beta-auto pm-beta-quick-more" type="button" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)}>{showAll ? 'Show fewer worlds' : 'See all worlds'}</button>
      )}
      {worlds.length === 0 && <p>Choose a game mode to browse its worlds, or play a random world.</p>}
      <button className="pm-btn pm-btn-primary pm-beta-quick-play" type="button" onClick={(event) => onPlay(selected?.id, event)}>
        <IconPlay /> {premium ? (selected ? `Generate premium ${selected.label} (AI)` : 'Generate a premium world (AI)') : (selected ? `Play ${selected.label}` : 'Play a Quick Start world')}
      </button>
      <p>{premium ? 'Creates or reuses a matching premium art pack. New artwork uses your AI allowance; the thumbnails show the original world.' : 'Original preset artwork. You can tune gameplay, save, and publish from the in-game settings.'}</p>
    </section>
  );
}
