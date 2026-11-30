# Dynamic terrain and environmental hazards

This terrain foundation follows Quest pursuit and precedes Loot & Power-ups. Open `/terrain-review` on a preview build to choose one of the local scenes. Use `?scenario=medieval`, `jungle`, `rooftop`, `volcanic`, `river`, or `endless` and optionally `&difficulty=easy`, `normal`, `hard`, or `ultra`.

| System | Files and behavior |
| --- | --- |
| Creation and compatibility | `ScreenZero.jsx`, `gameplaySettings.js`, and `terrainPlan.js` select versioned terrain after explicit settings and final artwork metadata resolve. Side-view mode, specific terrain language, explicit flat or no-gap instructions, and reliable theme tags drive the choice. Saved and shared configs keep the metadata. Earlier configs without it keep their original floors. |
| Action Quest | `PlatformerMode.js` builds stepped-elevation segments and optional elevated shelves and stepping stones. A swept footprint graph validates the ground route through all segments, including optional solid geometry. Narrower, flatter variants are tried before a safe continuous fallback. The end of the final stage is reserved for the Guardian. |
| Enemy navigation | `QuestPursuit.js` and `surfaceNavigation.js` route against real segment and platform colliders. Enemies remember unsuccessful links for that run and can choose another route. Hazard removal feeds the existing required-enemy set. |
| Runner | `RunnerMode.js` and `TerrainGeometry.js` scroll solid bodies and the existing ground texture together. The planner uses actual jump and run settings, body width, advance warning, an obstacle-free approach and recovery interval, and a guaranteed safe end strip. A small visible set of terrain objects and a shared graphics layer are reused. The endless planner discards old records as they scroll off. |
| Outcomes and art | `GameManagerScene.js` disables the old floor collider and art only for an active segmented plan. Deep water, lava, and falls end a run through the existing defeat flow, even during ordinary combat immunity. Terrain caps reuse current textures. Lightweight solid-color rims and liquid highlights identify the hazard. |

The browser suite uses real Arcade gravity and collision with local game fixtures. It drives desktop and touch jump inputs, checks raised landings and cause-specific defeat, tests stage recovery and safe obstacle slots, and exercises the Guardian and cached artwork. It seeds the player near a tested gap or gate for repeatability. The endless stress case advances the terrain clock over 57,000 world pixels to check pool bounds after a physical jump. Automated checks block off-origin and non-GET traffic. Run `node scripts/test-terrain-plan.mjs` and `PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4211 python scripts/test-dynamic-terrain-browser.py` against a local preview.

## Review limits

Terrain uses rectangular Arcade bodies. Quest has stepped height changes and optional elevated routes. Runner uses level landing strips. True slopes, more detailed animated liquids, and custom panoramic artwork integration are future work. The coarse local enemy art still differs in pixel density from the forest. The prototype uses authored role textures while external generated games retain their original enemy art.

Unusual movement settings may leave insufficient jump reach. The planner reduces the challenge or keeps a continuous floor for those settings. Live Quest movement changes regenerate the current stage with the new geometry while preserving its stage number, hearts and score. This repopulates that stage's encounter. Runner fills pending gaps that the new settings cannot safely cross. Graphs are computed on stage build, with bounded target refreshes during play. Physical Android performance and final look remain review items.

There are no new media downloads or paid generation steps. This change uses no new cache keys or provider operations.
