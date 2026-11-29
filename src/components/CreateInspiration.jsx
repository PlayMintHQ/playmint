import { useState } from 'react';
import { IconCheck, IconRemix } from './Icons';

const concepts = [
  {
    name: 'Pixel Dusk', image: 'game-forest-echoes',
    alt: 'A glowing forest under a purple moon, with waterfalls and floating platforms.',
    prompt: 'A magical purple forest at dusk, lit by violet moonlight. Silver waterfalls spill between mossy cliffs, with floating stone platforms above soft mist and lanterns among ancient roots.',
  },
  {
    name: 'Neon City', image: 'game-neon-tokyo',
    alt: 'Neon signs and rooftops in a futuristic Tokyo skyline.',
    prompt: 'A futuristic cyberpunk city at night with cyan and magenta neon signs, rain-slick rooftops, layers of skyscrapers and illuminated skybridges above narrow streets.',
  },
  {
    name: 'Snow Temple', image: 'game-snowfall',
    alt: 'Snow-covered temples and red trees in a mountain landscape.',
    prompt: 'Snowy mountain temples surrounded by crimson maple trees, with snow-dusted pagoda roofs, stone stairways and icy ledges beneath pale peaks.',
  },
  {
    name: 'Desert Sun', image: 'game-desert',
    alt: 'A sunlit desert temple guarded by a giant scorpion.',
    prompt: 'Ancient desert temples and sandstone ruins under a golden sun, guarded by giant scorpion enemies. Wind-carved dunes surround crumbling columns and carved stone passages.',
  },
  {
    name: 'Lava Cave', image: 'game-lava',
    alt: 'Dark platforms above rivers of glowing lava.',
    prompt: 'A volcanic cavern with glowing rivers of lava and cracked basalt platforms above molten rock. Ash drifts past jagged walls as orange light reflects off black stone.',
  },
];

export default function CreateInspiration({ modeLabel, modeRequired, onCreate, disabled }) {
  const [selected, setSelected] = useState(concepts[0]);
  const modeMessage = modeRequired
    ? 'Choose Runner, Action Quest, or Shooter Arena above, then select Create this world again.'
    : modeLabel ? `Game mode · ${modeLabel}` : 'Select a game mode above to create this world.';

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
        <div className="pm-beta-inspiration-create">
          <p id="pm-beta-inspiration-mode" role="status" className={modeRequired ? 'pm-beta-inspiration-mode-required' : undefined}>
            {modeMessage}
          </p>
          <button type="button" className="pm-btn pm-btn-primary" disabled={disabled}
            aria-describedby="pm-beta-inspiration-mode" onClick={() => onCreate(selected.prompt)}>
            <IconRemix /> Create this world
          </button>
        </div>
      </div>
    </details>
  );
}
