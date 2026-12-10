import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { gameAudio } from '../game/audio/index';
import { selectSoundscape, TRACK_NAMES } from '../game/audio/selection';
import './AudioSettings.css';

export default function AudioSettings({ open, onOpenChange, config }) {
  const settings = useSyncExternalStore(gameAudio.subscribe, gameAudio.getPreferences);
  const panelId = useId();
  const container = useRef(null);
  const trigger = useRef(null);

  useEffect(() => () => onOpenChange(false), [onOpenChange]);

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!container.current?.contains(event.target)) onOpenChange(false);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(false);
      trigger.current?.focus();
    };
    window.addEventListener('pointerdown', closeOutside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', closeOutside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open, onOpenChange]);

  return (
    <div className="pm-game-audio" ref={container}>
      <button
        type="button"
        className="pm-btn pm-btn-outline hud-header__icon-btn pm-game-audio__toggle"
        aria-label="Réglages audio"
        aria-expanded={open}
        aria-controls={panelId}
        title={settings.muted ? 'Réglages audio (son coupé)' : 'Réglages audio'}
        ref={trigger}
        onClick={() => onOpenChange(!open)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4z" />
          {settings.muted ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />}
        </svg>
      </button>
      {open && (
        <div id={panelId} className="pm-game-audio__panel" role="group" aria-label="Audio du jeu">
          <p>Musique · {TRACK_NAMES[selectSoundscape(config).track] || 'Désactivée'}</p>
          {[['music', 'Musique'], ['effects', 'Bruitages']].map(([channel, label]) => (
            <label key={channel}>
              <span>{label}</span><span aria-hidden="true">{Math.round(settings[channel] * 100)}%</span>
              <input
                type="range" min="0" max="100" value={Math.round(settings[channel] * 100)}
                aria-label={label}
                onChange={(event) => gameAudio.setPreferences({ [channel]: Number(event.target.value) / 100 }, event.nativeEvent)}
              />
            </label>
          ))}
          <label className="pm-game-audio__mute">
            <input type="checkbox" checked={settings.muted} onChange={(event) => gameAudio.setPreferences({ muted: event.target.checked }, event.nativeEvent)} />
            Couper le son
          </label>
        </div>
      )}
    </div>
  );
}
