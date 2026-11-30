# Action Quest melee clip handoff

The review fixture uses the shipped purple hero from `public/assets/dude.png` and six hand-authored punch frames. Open `/melee-preview` in Vite dev or a Vercel preview. It runs the normal Phaser scene and touch controls with local art. The review route and its fixture are stripped from production builds.

## Asset package for Bogdan

Deliver the approved hero's locomotion sheet (or its exact existing art reference), an RGBA PNG melee sheet for that same hero and equipment, and the manifest fields below. Start with an unarmed punch and an approved sword or katana hero. Axe chop and spear thrust can follow using the same format.

| Deliverable | Poses in order |
| --- | --- |
| Unarmed forward punch | Wind-up, extended fist contact, follow-through, retract, settle, ready |
| Sword or katana slash | Draw weapon back, blade contact, follow-through, retract, settle, ready |
| Axe chop | Raise axe, edge contact, follow-through, lift back, settle, ready |
| Spear thrust | Draw spear back, point contact, follow-through, retract, settle, ready |

- Keep the actual weapon in the character's grasp throughout the sequence. Match the hero's proportions, outfit, palette, and pixels per unit to the locomotion sheet. The swing or thrust should read from the character frames including on a small screen.
- Export six equal cells per facing, with the feet at bottom center throughout. Use the **same pixel height** as the approved locomotion cells and add symmetric horizontal space for the hand or weapon. The fixture's hero cells are 32×48 and its melee cells are 64×48, so its one-row PNG is 384×48.
- Use one row if the character and weapon may be mirrored. Deliver two rows when handedness, costume, or grip needs separate artwork. Keep the timing and contact column identical across rows, with the manifest's native facing in the first row and its opposite in the second.
- Start at 300–330 ms total, with contact in the first or second cell. For the six-frame, 324 ms fixture the contact column is index 1 (54 ms after playback starts). Existing damage can register on the first physics step. The contact marker records the art pose and serves future timing work. This stage preserves the existing forward hitbox, its lifetime, and the 400 ms cooldown.
- Keep the PNG and matching hero sheet under the current cache upload budget (3.6 MiB each). Keep the transparent cell bounds intact. An upload that downscales one sheet independently can break alignment and will cause the clip to fall back.

## Cache and metadata contract

Use `preloadedImages.player_melee` for the decoded PNG and the existing `assetMeta.slots` metadata. The cache stores the attachment as `games/<artId>/player_melee.png` with the rest of the art. There is no cache schema or database migration.

```json
{
  "player": {
    "heroRef": "approved-hero-and-equipment-art-v1",
    "facingVerified": true,
    "meleeEquipment": { "kind": "unarmed", "verified": true }
  },
  "player_melee": {
    "version": 1,
    "heroRef": "approved-hero-and-equipment-art-v1",
    "weaponKind": "unarmed",
    "facing": "right",
    "mirrorSafe": true,
    "frames": { "cols": 6, "rows": 1, "frameWidth": 64, "frameHeight": 48 },
    "contactFrame": 1,
    "durationMs": 324
  }
}
```

Merge the example `player` fields into the existing locomotion metadata. Set `heroRef` to the reviewed, immutable appearance revision. Use a new reference whenever the hero or equipment artwork changes. Verify what the character is holding from the approved sprite and use a stable kind such as `katana`, `axe`, `spear` or `unarmed`. A prompt mentioning a weapon supplies no equipment verification.

The renderer checks the matching hero reference, weapon kind, facing, dimensions and timing before using the clip. A one-row clip with `mirrorSafe: false` plays only in its native direction. Other cases use the existing flash and slash when the clip or matching direction is missing. A damaged optional file leaves the rest of the game art available. The actual locomotion sprite continues driving movement and projectile facing.

Future PixelLab ingestion can attach a reviewed sheet here and reuse it under the exact hero appearance, equipment, clip revision and direction layout. New hero art needs a new matching clip. Existing saved games continue to work with their original assets. Provider requests and Runner animation are outside this clip contract.

## Local checks

- `node scripts/test-action-melee.mjs` checks metadata, invalid pairing, mirror behavior, and native left/right frame selection.
- `npm run dev -- --host 127.0.0.1 --port 4184` and `python scripts/test-action-melee-browser.py` run the Chromium checks. The browser test requires Python Playwright and Chromium. It blocks external requests and uses only local game art and a local IndexedDB fixture.
