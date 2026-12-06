# Native 2D Retro — NES/SNES direction

The Verdant Ruins rendered-3D candidate was rejected for artistic reasons.
Keep the latest PlayMint gameplay baseline intact. Existing generated art,
audio, menu, Creator, enemy combat, stage progression and boss tuning remain
authoritative. The new native catalog is not a production feature yet.

Source intake: the three CC0 archives in scripts/import_native_pixel_sources.py
were downloaded and verified by SHA-256. Native side-view forest layers, actors,
spritesheets, and four-direction RPG assets are imported without resampling.
These external packs supplement, not replace, the existing eight libraries.
All art is pending whole-world approval. Never infer an attack/death clip
from a walk cycle; do not approve 3D rendered art as NES/SNES native art.

Offline reproducible command:
python3 scripts/import_native_pixel_sources.py --archives /path/to/archives --output dev/assets/native-pixel-sources --download

The four-direction pose helper is a pure building block; it has not yet been
wired into Shooter Arena. Preserve aiming angle and physics when implementing
the renderer. No new playable preview or production release is claimed.
