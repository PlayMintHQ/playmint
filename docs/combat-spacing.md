# Combat distance and contact damage

Quest pursuers use Arcade body edges for their preferred melee gap and strike reach. Once both actors are on the same accessible surface, chasers and heavy enemies stop within striking distance, face the player, and reapproach if the player changes position. Their attack preparation, damage and recovery are preserved. Cross-platform pursuit continues to use the existing surface graph. Archers seek firing positions away from the player, and Arena ranged units can retreat along an unobstructed path.

Quest and Arena both collect real body overlaps and apply at most one contact event per physics step. Ordinary enemies cause one heart of damage. Any boss causes two. When contacts begin in the same step, the largest hit wins. An actor already touching the player cannot cause a second contact event until it separates and re-enters. Existing damage immunity protects across all sources. A shield absorbs the whole contact event, and a boss charge stops pushing into the player after confirmed contact. Quest melee strikes yield to contact damage for intersecting bodies. Existing projectile rules, pickups, environmental deaths, enemy health and difficulty health presets are preserved.

## Playtest

- Quest spacing and archer behavior use `/visual-quality-review?mode=quest&look=after`.
- The Iron Warden charge uses `/boss-review?mode=champion`.
- Arena robot contact uses `/boss-review?mode=robot`.
- Add `&difficulty=easy|normal|hard|ultra` on a boss route to change the health preset.

```sh
node scripts/test-enemy-contact.mjs
VERCEL_ENV=preview npm run build
npm run preview -- --host 127.0.0.1 --port 4251
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4251 python scripts/test-enemy-contact-browser.py
```

## Continuous Action Quest engagement

The older Quest logic refreshed its last-seen timer only during movement. Windup, recovery, and navigation early returns could leave that timer stale. Quest now updates target perception before those decisions on every gameplay tick. A new engagement shows one brief awareness cue. Attack preparation and attack recovery keep their existing timings. During a temporary route obstruction the enemy remains in combat and looks for a new path. It returns to patrol once its target has been undetected for the memory window.

New and existing campaign encounters use 4,500 ms of memory by default. A version 1 encounter can supply a bounded `questEncounters.engagementMemoryMs` override from 2,500 to 12,000 ms. Legacy saves without campaign encounter rules keep their existing movement. Difficulty health, attack timing, guards, gate logic, and boss tuning keep their established behavior.

```sh
node scripts/test-quest-engagement.mjs
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4253 python scripts/test-quest-engagement-browser.py
```

The runtime test observes three real attack releases per encounter with the target surviving for timing measurements. It covers chasers, archers and heavy enemies, all four difficulty presets, keyboard and touch, jumping, a brief escape and genuine re-engagement. A separate combat test exercises actual damage, contact, shields, and immunity.
