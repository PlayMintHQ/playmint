import { useState } from 'react';
import { inspectTrialCast } from '../game/visualQuality/trialCast.js';

function CastPanel({ title }) {
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('');
  async function inspect(event) {
    const file = event.target.files?.[0];
    setResults([]);
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setStatus('Choose a PNG, JPEG or WebP under 8 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    setStatus('Inspecting the three cells…');
    try {
      setResults(await inspectTrialCast(url));
      setStatus('Review identity, equipment, perspective and attack anchors separately.');
    } catch {
      setStatus('The contact sheet could not be decoded or split into three cells.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return (
    <section>
      <h2>{title}</h2>
      <label>{title} contact sheet <input type="file" accept="image/png,image/jpeg,image/webp" onChange={inspect} /></label>
      <p role="status">{status}</p>
      {results.map((cell) => (
        <figure key={cell.role}>
          {cell.image && <img src={cell.image} alt={`Unverified ${cell.expected} candidate`} />}
          <figcaption>{cell.expected} · {cell.report.status}{cell.boxFlag ? ' · check backdrop' : ''}</figcaption>
          {cell.playtestTexture && <a href={cell.playtestTexture} download={`quest-${cell.role}.png`}>Download playtest candidate</a>}
        </figure>
      ))}
    </section>
  );
}

export default function GeminiTrialReview() {
  return (
    <main className="pm-game-entry vq-review">
      <h1>Gemini cast sheet review</h1>
      <p>These images stay in this browser. The reviewer sends no Gemini requests.</p>
      <CastPanel title="Baseline" />
      <CastPanel title="Stage 5" />
    </main>
  );
}
