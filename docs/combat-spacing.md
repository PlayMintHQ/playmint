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

The older Quest logic refreshed its last-seen timer only during movement. Windup, recovery, and navigation early returns could leave that timer stale. Quest now updates target perception before those decisions on every gameplay tick. A new engagement shows one brief **Alerted** cue. During a temporary route obstruction the enemy remains in combat and looks for a new path. It returns to patrol once its target has been undetected for the memory window.

New and existing campaign encounters use 4,500 ms of memory by default. A version 1 encounter can supply a bounded `questEncounters.engagementMemoryMs` override from 2,500 to 12,000 ms. Legacy saves without campaign encounter rules keep their existing movement.

```sh
node scripts/test-quest-engagement.mjs
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4253 python scripts/test-quest-engagement-browser.py
```

The runtime test observes three real attack releases per encounter with the target surviving for timing measurements. It covers chasers, archers and heavy enemies, all four difficulty presets, keyboard and touch, jumping, a brief escape and genuine re-engagement. A separate combat test exercises actual damage, contact, shields, and immunity.

## Attack cadence and gameplay evidence

The previous build displayed the same exclamation mark for every attack windup. A Normal swordsman had a 780 ms windup and a 2,150 ms cooldown. The player could wait 2.95 seconds between releases even when standing in range and keeping the enemy engaged. Quest now shows a directional charge bar during windup. On Normal, a swordsman gets a 500 ms warning and a 1,050 ms cooldown. The first 360 ms of that cooldown is visible recovery. Heavy and ranged enemies get extra preparation time. The existing ranged aim line, attack concurrency, ranges, attack damage, and Arena and boss timings still apply.

| Difficulty | Swordsman | Archer | Heavy guard |
| --- | ---: | ---: | ---: |
| Easy | 2.22 s | 2.50 s | 2.43 s |
| Normal | 1.58 s | 1.85 s | 1.80 s |
| Hard | 1.37 s | 1.65 s | 1.58 s |
| Ultra Hard | 1.25 s | 1.52 s | 1.46 s |

These are median release intervals from 12 runs of at least 15 seconds in Phaser. Each run recorded one detection cue and zero body overlap. Desktop Chromium covered Easy and Hard. Touch-emulated Chromium covered Normal and Ultra Hard. The cadence fixture kept the player immune so the same enemy could complete many attacks. The separate browser runs confirmed actual attacks, body contact and re-entry, shields, immunity, pursuit across platforms, gate progression, and Guardian victory.

The Normal swordsman trace below is in milliseconds relative to the first detection. The baseline uses original commit `567490c`.

| Cycle | Baseline release / attack end / recovery end | Updated release / attack end / recovery end |
| --- | ---: | ---: |
| Initial detection | 0 | 0 |
| 1 | 1431 / 1598 / 1748 | 1166 / 1332 / 1532 |
| 2 | 4381 / 4547 / 4697 | 2748 / 2915 / 3115 |
| 3 | 7331 / 7481 / 7631 | 4315 / 4480 / 4681 |
| 4 | 10280 / 10447 / 10597 | 5898 / 6048 / 6265 |

Touch-emulated Phaser captures during windup. [Baseline exclamation](evidence/combat-cadence/normal-before.png) · [Updated directional warning](evidence/combat-cadence/normal-after.png)

```sh
node scripts/test-quest-attack-timing.mjs
for difficulty in 2 5 8 10; do
  PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4253 python scripts/test-quest-cadence-browser.py --difficulty "$difficulty"
done
```
