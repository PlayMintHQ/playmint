import { useRef, useState } from 'react';
import { IconPlay } from '../components/Icons';
import victory from './victory-audio/victory.mp3?url&no-inline';
import happyEnding from './victory-audio/happy-ending.mp3?url&no-inline';
import marchingFanfare from './victory-audio/marching-fanfare.mp3?url&no-inline';
import './VictoryAudioReview.css';

const source = 'https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7';
const options = [
  { id: 'A', title: 'Victory', style: '16-bit arcade', detail: 'A bright lead builds to a decisive final chord.', duration: 5.3, audio: victory, original: 'SNES/wav/victory.wav' },
  { id: 'B', title: 'Happy Ending', style: 'Game Boy chiptune', detail: 'A playful pulse melody with a cheerful resolution.', duration: 5.6, audio: happyEnding, original: 'GB/fanfares/wav/happy_ending.wav' },
  { id: 'C', title: 'Marching Fanfare', style: '16-bit fanfare', detail: 'A rhythmic march with a more ceremonial finish.', duration: 5.9, audio: marchingFanfare, original: 'SNES/wav/marching_fanfare.wav' },
];

function PauseIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <rect x="3" y="2" width="3" height="12" rx="1" /><rect x="10" y="2" width="3" height="12" rx="1" />
  </svg>;
}

export default function VictoryAudioReview() {
  const player = useRef(null);
  const [active, setActive] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  function toggle(option) {
    const audio = player.current;
    setFailed(false);
    if (audio.dataset.option === option.id && !audio.paused) {
      audio.pause();
      return;
    }
    if (audio.dataset.option !== option.id || audio.error) {
      audio.pause();
      audio.dataset.option = option.id;
      audio.src = option.audio;
      setActive(option.id);
      setProgress(0);
    }
    if (audio.ended) audio.currentTime = 0;
    const selected = audio.src;
    audio.play().catch((error) => {
      if (audio.src === selected && error.name !== 'AbortError') setFailed(true);
    });
  }

  return (
    <div className="pm-beta-shell pm-victory-review">
      <header className="pm-beta-width pm-victory-review__header">
        <a href="/" aria-label="PlayMint home"><img src="/assets/Logo_PlayMint_(transparent).png" alt="PlayMint" /></a>
        <a href="/" className="pm-victory-review__back">Back to PlayMint</a>
      </header>
      <main className="pm-beta-width pm-victory-review__main">
        <h1>Choose a victory fanfare</h1>
        <p className="pm-victory-review__intro">Compare three options for the final victory screen. Play one at a time and let it run through the ending.</p>
        <div className="pm-victory-review__tracks">
          {options.map((option) => {
            const isPlaying = active === option.id && playing;
            return (
              <article key={option.id} className="pm-victory-review__track" data-active={active === option.id}>
                <div className="pm-victory-review__meta"><span>Option {option.id}</span><span>{option.duration.toFixed(1)} s</span></div>
                <h2>{option.title}</h2>
                <p className="pm-victory-review__style">{option.style}</p>
                <p className="pm-victory-review__detail">{option.detail}</p>
                <progress value={active === option.id ? progress : 0} max="1" aria-label={`${option.title} playback position`} />
                <button className="pm-btn pm-btn-primary" type="button" onClick={() => toggle(option)} aria-label={`${isPlaying ? 'Pause' : 'Play'} ${option.title}`}>
                  {isPlaying ? <PauseIcon /> : <span aria-hidden="true"><IconPlay /></span>} {isPlaying ? 'Pause' : 'Play'}
                </button>
                <a className="pm-victory-review__source" href={`${source}/${option.original}`}>Original recording</a>
              </article>
            );
          })}
        </div>
        {failed && <p className="pm-victory-review__notice" role="alert">Playback failed. Press Play to try again.</p>}
        <p className="pm-victory-review__notice">Music by Beatscribe · <a href={`${source}/README.md`}>CC0 source and credits</a>. The current game cue stays in place until a fanfare is approved.</p>
      </main>
      <audio ref={player} preload="none"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onError={() => { setPlaying(false); setFailed(true); }}
        onTimeUpdate={({ currentTarget }) => {
          setProgress(currentTarget.duration > 0 ? currentTarget.currentTime / currentTarget.duration : 0);
        }} />
    </div>
  );
}
