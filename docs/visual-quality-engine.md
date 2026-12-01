# Stage 5 — Visual Quality Engine

Stage 5 adds a versioned art direction to the existing Gemini generation and redraw pipeline. The selected game mode determines the camera. The existing designer supplies the style, palette, terrain material and named subjects. The engine adds a shared perspective, density, lighting and readability brief to individual images, combined props, and arena materials. The contextual boss adapter uses the shared palette when available. Projectile impacts and hit sparks use the established contrast colors for the world.

## Before and after

Open `/visual-quality-review` on a Preview deployment and select a mode. Each pair uses the same seed, world geometry, physics, enemy roles and settings.

| Scenario | Before | After |
| --- | --- | --- |
| Action Quest — Ruins of the River Gate | [Before](evidence/visual-quality/quest-before-desktop.jpg) | [After](evidence/visual-quality/quest-after-desktop.jpg) |
| Shooter Arena — Neon Foundry Arena | [Before](evidence/visual-quality/arena-before-desktop.jpg) | [After](evidence/visual-quality/arena-after-desktop.jpg) |
| Finite Runner — Ember Rift Run | [Before](evidence/visual-quality/runner-before-touch.jpg) | [After](evidence/visual-quality/runner-after-touch.jpg) |

Eight original pixel-art files cover the two combat fixtures. They include a side-view knight with locally authored poses, a top-down Arena operative, and three identifiable enemy silhouettes for each mode. The detailed enemy variants keep the originals' 54×48 texture footprints. Details are drawn at native resolution. The flat Arena markings follow the current material palette and never add walls. Side-view terrain retains the base art and gains ledges drawn against its physical boundaries, water reflections, and layered lava. Hazard geometry and death causes still come from the engine.

Only an opted-in, mode- and theme-compatible fixture can select those local hero and enemy textures. This preserves existing generated and PixelLab characters. Absent or incompatible artwork uses the original roster or player texture as applicable. Existing cached games without a quality contract remain readable.

## Validation and recovery

The free validation runs on processed sprites before newly generated assets are accepted. It records visible bounds, transparent coverage, soft alpha, pale edge artifacts, duplicate run frames, unusually different frame proportions and variation in the measured foot baseline. It checks column, row and frame geometry against the actual image. Questionable measurements produce a review flag. These checks do not claim to verify a character's identity, anatomy, visual perspective or animation quality.

For small static props, the engine can remove a detached pale edge strip once, remeasure the image, and keep the correction only when most visible pixels survive and the artifact is gone. It preserves dimensions and leaves character sheets unchanged. An entirely empty result is unusable and enters the existing optional-slot or required-asset fallback. A verified replacement may be reused only when the identity, slot, versioned art direction, geometry and passed report agree. The current shared cache keeps its exact keys and approved legacy replay behavior. No cache invalidation or new automatic redraw was added.

Stage 6 can use the same direction key, frame dimensions, measured bounds, baseline and review reasons for PixelLab candidates. This branch does not request new poses. Production-quality anatomy and contact timing should still be assessed on reviewed frames rendered in Phaser.

## Verification

```sh
node scripts/test-visual-quality.mjs
VERCEL_ENV=preview npm run build
npm run preview -- --host 127.0.0.1 --port 4241
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4241 python scripts/test-visual-quality-browser.py
```

With a local Vite dev server on port 4242, set `PLAYMINT_VISUAL_QA_DEV_URL=http://127.0.0.1:4242` to also run actual canvas correction and recovery with simulated provider output. Browser runs use desktop and touch-emulated Chromium. They compare collision geometry, player dimensions, regular enemy role assignment and counts, manual Arena fire, and actual water/lava deaths. The comparison route loads only local fixtures.

No paid calls, credentials, billing policies, migrations or live production deployments are required. No runtime image processing runs per frame. The only recurring visual work is a capped set of terrain details on scrolling Runner gaps. Generated character fidelity and physical-device performance still require later validation. The fixture assets add less than 8 KB combined, and the Preview routes only load the relevant kit.
