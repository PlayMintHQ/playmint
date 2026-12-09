# PlayMint Audio Lite

Open **Audio settings** in the gameplay header to adjust Music volume and Sound effects volume independently or mute both. Defaults are 35% music and 65% effects. PlayMint stores the mix on the device and restores it across games and visits. The panel pauses the run while it is open. Play, Create, and Quick Start prime the audio device from the same press that starts the game. A direct link in a fresh document shows **Tap to Play** when browser policy requires a gesture. That press starts the run and its soundtrack together.

## Runtime and theme selection

The shared audio manager owns one lazily opened Web Audio context, one active music source, and up to eight simultaneous effects. It follows the Phaser scene lifecycle, pauses when a game overlay opens or the document is hidden, stops music at the result, and releases the old sources on restart or exit. The active loop carries through intermediate Phaser stage changes. A short idle delay suspends the device after leaving gameplay. Failed decoding is silent and gameplay continues.

Shooter Arena always plays the combat loop. The game mode takes priority over the visual theme, from Quick Start and built-in worlds to saved and generated games. Future Arena variants can be chosen from combat tracks. Runner and Action Quest follow the current artwork. Actual built-in artwork takes precedence when a game falls back to it. Original Quick Start worlds have curated mappings, and generated or restored artwork can use matching environment tags and established theme keys. An ordinary generated city, conflicting environments, and unknown settings use the neutral loop when there is no more specific match. The Audio settings panel, settings storage, and playback require no provider, account, or game record.

Runner supports endless and finite campaigns and plays a jump, landing, pickup, obstacle collision and game-over sound. Action Quest uses distinct sounds for melee, the verified punch and the independent projectile, as well as impacts, damage, defeats, pickups and results. Shooter Arena plays shots only for real projectiles. Intermediate clears use a short cue. Final victory in any mode plays the approved fanfare.

## Music assets

All tracks are existing human-authored recordings licensed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). CC0 permits commercial use, editing and redistribution within PlayMint and does not require in-product attribution. Credits are recorded here. Tracks were remastered to mono MP3 at 24 kHz and 48 kb/s, with a short crossblend at the loop boundary. The ice track uses a repeated 26-second phrase from the original recording.

| PlayMint track | Original recording and author |
| --- | --- |
| Neutral / Adventure | Stage 2 by Juhani Junkala (SubspaceAudio), [4 Chiptunes (Adventure)](https://opengameart.org/content/4-chiptunes-adventure) |
| Fantasy / Medieval | A Place I Call Home by Juhani Junkala, [JRPG Pack 4 Calm](https://opengameart.org/content/jrpg-pack-4-calm) |
| Forest / Jungle | Peaceful Days by Juhani Junkala, [JRPG Pack 4 Calm](https://opengameart.org/content/jrpg-pack-4-calm) |
| Cyberpunk / Futuristic | Project Utopia by congusbongus, [original seamless loop](https://opengameart.org/content/project-utopia-seamless-loop) |
| Snow / Ice | Peaceful Theme by pebonius, [original track](https://opengameart.org/content/peaceful-theme) |
| Desert | Head in the Sand by congusbongus, [original seamless loop](https://opengameart.org/content/head-in-the-sand-seamless-loop) |
| Lava / Volcanic | Level 3 by Juhani Junkala, [5 Chiptunes (Action)](https://opengameart.org/content/5-chiptunes-action) |
| Combat / Action | Level 2 by Juhani Junkala, [5 Chiptunes (Action)](https://opengameart.org/content/5-chiptunes-action) |

The exact source file redistributions are recorded in the [Asset Library credits](https://github.com/S3M1TR4SH/asset-library/blob/d93498e585d33ca7d30d6881e4a29cb44a80d155/LICENSES.md) and the [Anvil audio credits](https://github.com/7etsuo/anvil/blob/699f0f6a07c4d2c649c5a44f97a9a578db5677db/anvil/assets/audio/LICENSES.md). PlayMint does not include any of the sample projects' bundled audio.

## Effect bank

All 14 cues are from Kenney (Kenney Vleugels) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The originals were trimmed and level-matched in one mono PCM WAV at 16 kHz. `src/game/audio/effectClips.json` stores the playback offsets and durations.

| Pack | Original file stems and PlayMint cues |
| --- | --- |
| [Digital Audio](https://kenney.nl/assets/digital-audio) | `phaseJump1` jump, `powerUp2` pickup, `laser2` Quest projectile, `phaserDown2` enemy defeat, `threeTone1` wave clear |
| [Impact Sounds](https://kenney.nl/assets/impact-sounds) | `impactGeneric_light_000` landing, `impactSoft_heavy_000` obstacle collision, `impactSoft_medium_001` punch, `impactMetal_light_001` projectile impact, `impactSoft_medium_000` enemy damage, `impactSoft_heavy_001` player damage |
| [RPG Audio](https://kenney.nl/assets/rpg-audio) | `knifeSlice` original melee |
| [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | `laserRetro_000` Arena shot |
| [Music Jingles](https://kenney.nl/assets/music-jingles) | `jingles_NES00` game over |

Final result cues play once, after any impact or enemy-defeat sound still playing. The short wave-clear cue remains separate. Final victory uses the approved 5.28-second **Victory** by Beatscribe under CC0 1.0. The 31,916-byte master is identical to Option A in PR #9. PlayMint loads it on first victory, connects it to the effects mix, and cleans up its session source on retry or exit. [Original recording](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/SNES/wav/victory.wav) · [Pinned creator license](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/README.md)

The original Ogg redistributions were taken from the [Open Game SFX Index](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/SOURCES.md) at the pinned version.

## Delivery and checks

The static assets total about 2.73 MB. A first audible game downloads one 110–547 KB music track and one 186 KB effect bank. Disabled channels do not request their media. Vite gives the assets content-based filenames so repeats use the browser cache, while the manager keeps only the latest music buffer and the shared effect bank in memory. The audio system adds no per-frame or per-generation work and no Gemini or PixelLab calls.

Run `node scripts/test-audio-lite.mjs` for selection, activation, mixes, session teardown and sound bank validation. Run `npm run dev -- --host 127.0.0.1 --port 4188` and `python scripts/test-audio-lite-browser.py` for real Phaser and Web Audio checks in desktop and touch-emulated Chromium. Browser tests block external traffic and reject paid-route attempts.

### Runner restart follow-up

Repeated scene restarts reused Phaser's scale and input managers. Before the correction, each boot added a scale listener, two scene teardown listeners, and two touch pointers until Phaser's cap. Some earlier scene closures also left transition listeners behind. Resize and orientation work could remain queued across boots. Cleanup now removes the current run's hooks and timers. The game uses the touch pointers already allocated by its Phaser runtime. The audio sliders update audio preferences and gains. The panel uses the normal scene pause.

The regression test checks listener and pointer counts, stale orientation work, viewport bounds, texture identity, and animation after three restarts. It exercises both built-in art and a local IndexedDB sprite-sheet fixture. The original Android-only disappearance was not reproduced in the isolated Chromium run.

### Saved Shooter Arena review

Open `/audio-arena-review` on a branch preview to play **Ancient Ruins Assault**, a completed art set in PlayMint's existing shared Quick Start cache. The route loads the stored game configuration and artwork before starting the real app. Background character repairs are suppressed for the reviewed game. A missing or incomplete entry displays an error so the built-in prototype artwork cannot be mistaken for the stored version. The review route is excluded from production builds.

## Contextual soundtrack pilot: Japanese settings

The preview now recognizes Japanese settings in the prompt and art tags before choosing the general theme/mode loop. Traditional, futuristic urban and combat variants have distinct original eight-bar synthesized test compositions (not acoustic instrument recordings). They render locally only on selection; no Gemini or PixelLab usage. Explicit Japanese music instructions can override the generic built-in fallback. Other regions still use existing mappings until suitable curated tracks are added. Listening review on mobile remains required. Candidate licensed recordings for a later curated bank: Hot Springs Town by Kistol and Looping Japanese fight track by Pepsidog, both listed CC0 on OpenGameArt; neither recording is included in this commit. No production changes.
