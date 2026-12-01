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
