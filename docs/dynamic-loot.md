# Dynamic loot and power-ups

Use `/loot-review?mode=quest`, `?mode=arena`, or `?mode=runner` on a preview build. These scenes use local artwork, arena test items, and a higher Quest healing chance for review. New games created through PlayMint use the standard balance below.

| Mode | Pickup behavior |
| --- | --- |
| Action Quest | A heart restores one missing heart. Empowered Strike adds one point to the existing melee hit for 15 seconds. The animation, actual equipment and independent projectile control remain authoritative. A shield absorbs one ordinary hit. |
| Shooter Arena | Hearts and shields use the same health logic. Triple Shot fires three independently colliding projectiles per trigger for 12 seconds. Rapid Fire sets the trigger cooldown to 60% of the base, with a 90 ms floor, for 15 seconds. Piercing Shot lasts 10 seconds and can hit up to three distinct targets per projectile. A Triple Shot volley still deals at most one standard hit to the boss. |
| Runner | Gems are worth at least four ordinary coins. An 8-second magnet attracts nearby coins and gems. A shield removes the obstacle it intercepted. Double Score applies to collectible points for 10 seconds. Falling, drowning and lava remain fatal. |

`src/game/loot/rules.js` defines item IDs, compatibility, durations, balance, and the optional versioned `loot` config. Normal enemy baselines are 10% for missing-heart healing, 5% for a weapon upgrade, and 3.5% for a shield. Higher difficulty reduces the odds; heavy enemies receive a small bonus. Ultra Hard can roll a rare shield. One timed weapon slot holds the current upgrade. A later upgrade replaces it. Shields have one charge. Runner reward arcs are anchored to obstacle windows already checked against terrain and jump timing. Quests place drops above a player-reachable surface; Arena chooses a reachable position clear of cover and hazards. A drop can be omitted if it has no safe landing. Standard loose items expire after 10 gameplay seconds; very distant Runner items keep enough time to scroll into reach.

`Loot.js` reuses a single pickup overlap, a ten-item pool, and one shield/magnet graphic. It ages effects through the existing Phaser update guard. The HUD publishes when the visible seconds or active effects change. Audio Settings, gameplay pauses, and stage banners pause the clock. Active effects and their remaining time carry forward in a campaign. Scene rebuilds discard loose pickups. A retry or new game starts without effects. Dynamic state lives in memory; saved and shared games carry only the versioned rules. Older configs without those rules retain their original gameplay.

`art.js` builds small locally authored icons with environment palettes derived from available art metadata or built-in themes. Quest bonuses retain the hero's equipped art. These are reusable game icons. There are no new media downloads or paid provider operations.

## Repeatable checks

Run `node scripts/test-loot.mjs`, build with `VERCEL_ENV=preview npm run build` and serve with Vite Preview. Run `PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4215 python scripts/test-loot-browser.py`. The browser tests exercise actual Arcade overlaps, projectile bodies, scenery and Web Audio on desktop and emulated touch. They seed test positions and shorten selected timers for deterministic assertions. Provider and write traffic is blocked. Physical Android play and longer balance sessions remain review items.
