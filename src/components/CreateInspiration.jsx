import { useState } from 'react';
import { IconCheck } from './Icons';

const concepts = [
  { name: 'Pixel Dusk', image: 'game-forest-echoes', alt: 'A glowing forest under a purple moon, with waterfalls and floating platforms.' },
  { name: 'Neon City', image: 'game-neon-tokyo', alt: 'Neon signs and rooftops in a futuristic Tokyo skyline.' },
  { name: 'Snow Temple', image: 'game-snowfall', alt: 'Snow-covered temples and red trees in a mountain landscape.' },
  { name: 'Desert Sun', image: 'game-desert', alt: 'A sunlit desert temple guarded by a giant scorpion.' },
  { name: 'Lava Cave', image: 'game-lava', alt: 'A dark forest with platforms over glowing lava.' },
];

export default function CreateInspiration() {
  const [selected, setSelected] = useState(concepts[0]);

  return (
    <details className="pm-beta-inspiration">
      <summary>World inspiration</summary>
      <div className="pm-beta-inspiration-body">
        <div className="pm-beta-quick-worlds pm-beta-inspiration-grid" role="group" aria-label="Concept artwork">
          {concepts.map((concept) => (
            <button className="pm-beta-quick-world" key={concept.image} type="button"
              aria-pressed={concept === selected} onClick={() => setSelected(concept)}>
              <span className="pm-beta-quick-art">
                <img src={`/assets/beta/${concept.image}.webp`} alt="" loading="lazy" />
              </span>
              {concept === selected && <span className="pm-beta-mode-check"><IconCheck /></span>}
              <span>{concept.name}</span>
            </button>
          ))}
        </div>
        <figure className="pm-beta-inspiration-scene">
          <img src={`/assets/beta/${selected.image}.webp`} alt={selected.alt} loading="lazy" />
          <figcaption>{selected.name} · Concept artwork</figcaption>
        </figure>
      </div>
    </details>
  );
}
