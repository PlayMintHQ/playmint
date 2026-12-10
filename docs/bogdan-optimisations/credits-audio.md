# Crédits audio de PlayMint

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

## Trois boucles japonaises

Les compositions originales de PlayMint déclinent le même motif sur huit mesures pour un univers traditionnel, urbain ou de bataille. Le code de synthèse provient de la révision `2fca6e8`. Les fichiers MP3 de ce lot sont des rendus locaux de ce code. [Partition et synthèse](../../scripts/audio/japanLoops.mjs)

Pour reproduire le WAV traditionnel, depuis la racine du dépôt, exécuter la commande ci-dessous. FFmpeg permet de convertir chaque WAV avec `-ar 24000 -ac 1 -b:a 48k`.

```sh
node --input-type=module -e "import {renderJapanLoop} from './scripts/audio/japanLoops.mjs'; import {writeFileSync} from 'node:fs'; writeFileSync('/tmp/japan-traditional.wav', Buffer.from(renderJapanLoop('japan-traditional')))"
```
