# PlayMint offline QA / beta release gate

The goal is to stop spending Gemini/PixelLab credits on engine regression checks. This is a separate **local fixture** using the actual Phaser scene, no authentication, no production data, no API calls. Browser requests outside the local Vite origin and requests to /api are blocked and fail the case. Install steps require network access to download tools, not AI services.

## Run locally
- Node 22.12+ and Python 3, then npm ci
- python -m pip install playwright==1.51.0
- python -m playwright install chromium
- npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
- In a second terminal: python scripts/test-engine-browser.py
- Report: qa-results/report.json. Failure screenshots are local. Never run with real provider keys.

The tests cover actual local Phaser asset loading, walking animation frame changes, jump physics, slash playback, health, loot overlap, timed enemy strike, gate overlap, scene restarts, carried health/score, specific dragon and robot loading, victory, finite Runner finish, and manual Arena fire. Desktop and mobile-sized contexts. Some test setup positions actors and advances distances; no exhaustive playthrough. Mobile tests use keyboard simulation, not real touch UI. The fixture uses built-in artwork, so it cannot validate novel Gemini artwork, custom animated sprites, artistic Advanced/Premium quality, audio quality or public login/share. Those are independent release gates. Test failure is not a request for the founder to retry.

## Exit criteria
- All existing unit suites pass.
- All six browser cases pass, without external/API requests or asset errors.
- Additional actual generated hero and enemy animation tests (run/jump/attack/hurt), full route solvability, touch controls, guest save/publish/share, and contextual audio coverage are still required.
- Do not market Advanced/Premium before visual acceptance; keep unfinished tiers disabled for beta.
- One paid end-to-end generation per selected visual tier only after the offline gate is green, with a preapproved budget. Then invite a small quota-limited closed beta. No paid generation for unit or browser regression.
- This is a proposed release gate, not proof of readiness or automatic production protection. Do not promote production based only on Vercel build success.
