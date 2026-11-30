# Action Quest melee clip handoff

The original flash and slash are the default for Action Quest. An approved unarmed fighter with a matching punch clip can use the punch instead. The review fixture uses the shipped purple hero from `public/assets/dude.png` and six hand-authored punch frames. Open `/melee-preview` in Vite dev or a Vercel preview to try the verified boxer, katana wielder, sword wielder, unverified equipment, and legacy metadata. It runs the normal Phaser scene and touch controls with local art. The review route and its fixture are stripped from production builds.

## Asset package for Bogdan

Deliver the approved unarmed fighter's locomotion sheet (or its exact existing art reference), an RGBA PNG punch sheet for that same hero, and the manifest fields below. Sword, katana, axe and spear fighters currently use the original slash. The weapon poses below are references for a later integration.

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
    "meleeEquipment": { "kind": "unarmed", "verified": true },
    "meleeCombat": {
      "style": "punch",
      "reviewedPrompt": "An unarmed boxer who fights with their fists in a forest."
    }
  },
  "player_melee": {
    "version": 1,
    "heroRef": "approved-hero-and-equipment-art-v1",
    "weaponKind": "unarmed",
    "action": "punch",
    "facing": "right",
    "mirrorSafe": true,
    "frames": { "cols": 6, "rows": 1, "frameWidth": 64, "frameHeight": 48 },
    "contactFrame": 1,
    "durationMs": 324
  }
}
```

Merge the example `player` fields into the existing locomotion metadata. Set `heroRef` to the reviewed, immutable appearance revision. Use a new reference whenever the hero or equipment artwork changes. Verify the actual hero's equipment from the final artwork. For a verified unarmed hero whose combat style is a punch, record the original user prompt in `meleeCombat.reviewedPrompt` after checking that the hero and requested role support that style. The review concerns the playable hero. A boxer or sword mentioned in an enemy, prop or background description provides no evidence about the hero.

Playback requires verified `unarmed` equipment, an approved `punch` style for the game's current `sourcePrompt`, and a punch clip that matches the hero revision, facing, dimensions, and timing. The prompt match ignores differences in case and whitespace. A different prompt that reuses approved art falls back to the original slash until reviewed for that context. A one-row clip with `mirrorSafe: false` plays only in its native direction. A damaged or missing optional clip leaves the rest of the game art available. The actual locomotion sprite continues driving movement and projectile facing.

## Asset-pipeline dependency

The generation pipeline currently stores the art prompt, QA results, facing and frame data. It does not verify hero equipment or combat style. Curated clips can be attached after manual review using this contract. Automatically approving generated heroes requires a reliable way to check the *final* hero frames for equipment, interpret the requested combat style for the playable hero, and associate those results with an approved clip and an immutable art revision. Keep unclear results unapproved. Future PixelLab ingestion can reuse a reviewed sheet for the exact hero appearance, equipment, clip revision and direction layout. Changes to the hero art or reviewed prompt require a new approval. This stage makes no new provider requests.

## Local checks

- `node scripts/test-action-melee.mjs` checks prompt-bound approval, armed and unknown equipment, invalid pairing, and left/right frame selection.
- `npm run dev -- --host 127.0.0.1 --port 4184` and `python scripts/test-action-melee-browser.py` run the Chromium checks. The browser test requires Python Playwright and Chromium. It blocks external requests and uses only local game art and a local IndexedDB fixture.
