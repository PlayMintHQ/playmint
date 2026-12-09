# Bogdan baseline UX — 2026-12-09

- Historical game engine and art pipeline remain the default. Do not merge the whole beta branch.
- Navigation reuses the beta shell; Explore uses the historical public library and Profile uses historical authentication. Pricing is informational; no checkout.
- Keep Gemini and PixelLab credit balances separate. Historical PixelLab animation reporting uses generation-unit estimates (including fallback values when usage is missing), not a live credit balance. Failed/cancelled requests can still be billed.
- Server-only emergency switches: PLAYMINT_PAID_AI_DISABLED, PLAYMINT_GEMINI_DISABLED, PLAYMINT_PIXELLAB_DISABLED (1 or true). PixelLab polling existing jobs remains available. These switches are not a spending cap. No environment values changed by this commit.
- Before enabling higher-quality art or production promotion: port and verify cache compatibility, persistent server-side provider admission/budget reservations, separate provider limits including PixelLab credit units, no double charging on retry, and approved price/credit conversion. Preserve historical standard output and separate premium namespaces. Never claim a live balance from estimates.
- Validate guest creation, all five navigation tabs, shared links, save/remix, mobile play, and cost reports without paid calls first; controlled paid test only after operator approval. No production promotion.

## Visual profiles, phase 1

Standard remains the only enabled product profile. Advanced and Premium are visible but locked. Advanced's experimental implementation upgrades two static slots (far background, enemy) from the historical lite model to the existing flash image model, without enabling the costly quality/demo rescue ladder. It is not a validated visual upgrade. Advanced exact/matched reuse uses a new adv1 tier, separate from historical q0/q1/q2. Cache-only matching is now local (no Gemini matcher call). PixelLab paused/billing errors stop the retry ladder. No provider balance or approved price is inferred. Before unlocking Advanced, enforce and test durable budgets and verify the actual visual gain; Premium is design only. Legacy debug toggles are not the product profiles.
