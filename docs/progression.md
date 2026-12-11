# PlayMint campaign progression

Progression is built in four layers. The shared scene owns health, score, results and stage advancement. Runner and Action Quest reuse the existing scene restart path with a one-use continuation. Shooter Arena divides its existing wave sequence within the same scene. The final combat encounters reuse the current enemy groups, hit detection and artwork.

## Create and replay

Create offers Endless or Finite Runner and a choice of one to three levels for finite campaigns. Combat campaigns have a final boss even when set to one level. Shooter Arena partitions the configured total waves across the chosen stages and uses fewer stages when necessary to give each stage a wave. Each wave now uses exactly the configured enemy count, matching the prompt and the Enemies Per Wave control. This removes the historical extra enemy on each successive wave; enemy speed, firing cadence and starting hearts are unchanged.

The numeric difficulty slider is unchanged. Values 1–3 are Easy with five hearts, 4–6 are Normal with three, 7–8 are Hard with two and 9–10 are Ultra Hard with one. New combat games default to 5 unless explicitly set. Difficulty and movement settings are resolved after artwork restoration, so custom prompts, Quick Start and cache hits use the same settings. Changes to the in-game difficulty apply to starting hearts on the next retry. The current run keeps its remaining health.

Saved games and links carry the level count in the existing game config. An old game without a campaign keeps its original level and victory rules, with starting hearts based on its saved difficulty in Action Quest or Shooter Arena. Saving or sharing stores the game setup. Reopening starts a new run with full health. No checkpoint or database changes are required.

## Prototype encounters

- Runner levels increase in length and tighten obstacle intervals within the existing airtime limits. The player crosses a visible finish marker. Endless mode retains its existing stream.
- Action Quest varies layouts deterministically and applies the final movement physics. Zero regular enemies stays valid. The final Guardian is a separate encounter. It telegraphs a charge and pauses to recover. Melee and the independently enabled projectile can both damage it.
- The Arena Champion starts with 20 health on Normal. It repositions using arena navigation, telegraphs its spread and shoots distinct bolts that cover can block. The boss uses the existing manual shooting and aim assist as its damage path. Player hits take one heart and grant 900 ms of immunity. Existing lethal terrain bypasses hearts.

Stages reuse the scene’s loaded artwork and Audio Lite cues. The Arena stays on the same combat loop through stage transitions, with a bounded 16-bolt boss pool. Side-view stages reuse loaded textures, and layout generation is local. There are no new provider calls, data fields outside the existing game config, or media downloads. Boss-specific sprites, hit poses and animation assets can be developed with Bogdan after prototype balancing on devices.

Preview builds can open `/audio-arena-review?campaign=1` with the archived Ancient Ruins Assault asset set. This uses the existing completed art entry and disables generation and artwork repair on that review path.

## Enemy placement and gates

Action Quest measures collision surfaces from the Arcade bodies. Enemy body sizes and visible sprite bounds determine where an enemy can stand and patrol. Trimmed atlas frames and transparent padding contribute to the foot line so the visible feet rest on the same surface as the collider. The Guardian uses the same placement on the clear ground beyond the final gate. A platform without enough open space is skipped and the configured enemy count remains the maximum.

Finish and exit gates are drawn with Phaser graphics. Their shapes and colors use the current artwork's environment or the neutral style when metadata is ambiguous. The final Quest gate shows **Boss Arena**. Gates are visual and retain the original overlap or crossing rules. Final victory and Game Over use separate Kenney cues. Level completion retains the short wave-clear cue.
