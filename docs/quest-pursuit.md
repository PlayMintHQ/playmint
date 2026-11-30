# Action Quest pursuit and combat gates

The version 1 Quest encounter rules apply to newly created campaigns and to the Medieval scenario at `/enemy-review?mode=quest`. Old saves without `questEncounters` retain their existing exit rules and enemy movement.

A scene builds a graph from Arcade collision bodies. An enemy's art footprint comes from its actual frames and body. Candidate jumps check launch and landing height, horizontal velocity, flight time and body clearance. Routes can climb or descend where a tested jump connects the surfaces. The scene uses Arcade velocity and gravity for execution. The planner refreshes a target route at most about three times per second per actor, apart from surface or state changes. When the target is unreachable, the actor patrols a safe lane. Ranged actors look for clear firing lines at bow range, then use the existing telegraph and projectile. Melee and heavy actors move along a valid route toward the player and use their regular attack timing.

The ground and elevated platforms both supply possible spawns. Only safely placed actors on player-reachable supports enter the required count. The HUD updates on defeat or removal. A zero-enemy campaign starts with the gate available. The final gate opens into the original Guardian encounter. Boss damage and controls continue through the existing combat systems.

New generated games with a single enemy slot use their own art for the pursuit chaser. The fixture archer and tank require a compatible cast. Mobile testers identified a density mismatch between the coarse fixture sprites and the detailed forest; this remains a confirmed visual-quality issue. Per-frame footprint alignment and attack timing remain independent of the fixture art.

The browser suite `scripts/test-quest-pursuit-browser.py` checks real Arcade takeoff and landing, mixed spawns, all three combat gates, removals, Guardian victory, zero enemies and legacy compatibility on desktop and emulated touch. Run it against a local preview using `PLAYMINT_AUDIO_TEST_URL`. Outside requests and non-GET traffic are blocked during the tests.
