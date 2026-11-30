# Victory fanfare listening preview

Open `/victory-audio-review` in a development or Vercel Preview build. The route uses one native audio player and loads the selected sample on demand. This preview does not set the in-game result cue or change Audio Lite settings.

## Source and mastering

All three original recordings are by Beatscribe. The creator explicitly dedicates the source repository’s fanfares under CC0. CC0 permits edits, commercial use and redistribution. The source credit is optional and included in PlayMint’s preview. [Pinned creator license](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/README.md) · [Creative Commons CC0 deed](https://creativecommons.org/publicdomain/zero/1.0/)

| Option | Original | Preview duration | Size |
| --- | --- | ---: | ---: |
| A. Victory | [16-bit Victory](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/SNES/wav/victory.wav) | 5.28 s | 31,916 bytes |
| B. Happy Ending | [Game Boy Happy Ending](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/GB/fanfares/wav/happy_ending.wav) | 5.62 s | 33,932 bytes |
| C. Marching Fanfare | [16-bit Marching Fanfare](https://github.com/Beatscribe/homebrew_vgm/blob/5a82f88b87bb442499685c494b7a96278121b4c7/SNES/wav/marching_fanfare.wav) | 5.86 s | 35,372 bytes |

The preview masters remove trailing silence from the source WAVs, slow the complete phrases to 80%, 85% and 73% of original tempo respectively with pitch preserved, and fade the final quiet tails. They preserve each recording’s final musical cadence. The mono 24 kHz / 48 kbps MP3s measure within about 0.7 LU of one another, with encoded true peaks below −2.7 dBTP. Durations include encoder padding and are rounded in the interface.

The review route and samples are excluded from the production build. The current game keeps `jingles_NES03` as victory, `threeTone1` for intermediate clears, and `jingles_NES00` for Game Over. After selection, a separate gameplay change can start the approved fanfare through the existing effects gain and single-result scheduling. Verify pause, retry, overlapping effects, Arena’s combat music and all three game results at that point.
