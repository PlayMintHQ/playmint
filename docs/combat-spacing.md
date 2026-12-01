# Combat distance and contact damage

Quest pursuers use Arcade body edges for their preferred melee gap and strike reach. Once both actors are on the same accessible surface, chasers and heavy enemies stop within striking distance, face the player, and reapproach if the player changes position. Cross-platform pursuit continues to use the existing surface graph. Archers seek firing positions away from the player, and Arena ranged units can retreat along an unobstructed path.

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

Quest updates target perception before combat and movement on every gameplay tick. A freshly spawned enemy can attack on the first update that finds the target and satisfies range, footing, and line-of-sight requirements. Pursuit continues during cooldown. The enemy remains engaged through temporary obstructions and returns to patrol after its target memory expires.

New and existing campaign encounters use 4,500 ms of memory by default. A version 1 encounter can supply a bounded `questEncounters.engagementMemoryMs` override from 2,500 to 12,000 ms. Legacy saves without campaign encounter rules keep their existing movement.

```sh
node scripts/test-quest-engagement.mjs
PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4253 python scripts/test-quest-engagement-browser.py
```

The engagement test covers chasers, archers and heavy enemies, all four difficulty presets, keyboard and touch, jumping, a brief escape and genuine re-engagement. A separate combat test exercises actual damage, contact, shields, and immunity.

## Attack cadence and gameplay evidence

Regular Quest attacks now use a single cooldown after release and have zero preparation indicators. Melee still shows its attack arc, and archers still launch a projectile at the existing speed. Contact damage, shields, and post-hit immunity still use the same damage rules. Arena and bosses retain their existing attacks and telegraphs.

| Difficulty | Swordsman cooldown | Archer cooldown | Heavy guard cooldown |
| --- | ---: | ---: | ---: |
| Easy | 1,050 ms | 1,200 ms | 1,150 ms |
| Normal | 850 ms | 1,000 ms | 950 ms |
| Hard | 700 ms | 850 ms | 800 ms |
| Ultra Hard | 600 ms | 750 ms | 700 ms |

The browser fixture begins with targets grounded and in valid range and keeps the player immune for 15 seconds to observe uninterrupted attacks. For example, the touch-emulated Normal swordsman released its first four attacks 0, 866, 1,732 and 2,587 ms after detection. Contact, immunity, shields, line of sight, projectile impact, progression and bosses are exercised separately in regular gameplay. [Touch-emulated melee attack in progress](evidence/combat-cadence/normal-immediate.png)

```sh
node scripts/test-quest-attack-timing.mjs
for difficulty in 2 5 8 10; do
  PLAYMINT_AUDIO_TEST_URL=http://127.0.0.1:4253 python scripts/test-quest-cadence-browser.py --difficulty "$difficulty"
done
```
