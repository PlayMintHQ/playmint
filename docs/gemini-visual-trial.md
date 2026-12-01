# Medieval Action Quest Gemini visual trial

**Approval scope `4db28e83940243897e8b`. Two image requests maximum. About $0.1344 in image output plus input and any thinking charges. Conservative PlayMint reservation ceiling $1.117390 for the pair.** This draft has used simulated responses only.

## First experiment

Use the same medieval forest brief, approved built-in forest backdrop reference, side view, equipment, proportions and slot scaffolds in both requests. Only the Stage 5 shared art-direction instructions differ. Generate one three-column contact sheet per arm with a swordsman, archer, and armored guard. Pin both to standard-tier `gemini-3.1-flash-image` (Nano Banana 2), 1K, 3:2, one response per request, and minimal thinking where supported. The isolated route uses the existing PlayMint request reservation, dispatch and settlement functions. It does not call the general browser Create flow, which can run the provider fallback ladder. It uses no text designer, visual-model reviewer, PixelLab, Pro rescue, or retried requests.

Flash Image 1K output is 1,120 image tokens at $60 per million, or $0.0672. Input is $0.50 per million and text or thinking is $3 per million. For example, 1,000 input tokens and zero thinking would be approximately $0.0677 per request and $0.1354 for the pair. Actual input and thinking usage can differ. The image reference is identical in both requests. [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

| Scope | Paid requests maximum | Image-output estimate | Maximum PlayMint reservations |
| --- | ---: | ---: | ---: |
| Baseline cast | 1 | $0.0672 | $0.558695 |
| Stage 5 cast | 1 | $0.0672 | $0.558695 |
| First trial | 2 | $0.1344 | $1.117390 |
| Complete matching scene, per arm | 5 | $0.3360 | $2.793475 |
| Complete two-arm scene comparison | 10 | $0.6720 | $5.586950 |

The complete-scene rows are a separate future quote. Per arm they include one 1K background, one 1K terrain swatch shared by ground and platforms, one 1K standing player sprite, one 1K three-enemy cast sheet and one 1K standing dragon sprite. They would be scheduled on two UTC days to keep each day's maximum exposure under $4. The table excludes the cost of other app generations. The two-image approval does not authorize full scenes, fresh animations, or retries. Existing animations and level geometry stay in both arms. A comparison that includes fully running generated hero or boss animation needs its own priced plan.

## Minimum account setup

The two-sheet experiment runs privately outside the Create flow. The workspace can run the exact PlayMint spending migration in local Postgres and PostgREST. A new hosted Supabase project or a Vercel secret is unnecessary for this experiment. This checks the actual ledger and image-processing path with matched requests. A full PlayMint generation test would also exercise the Create workflow, live assembly, and ordinary provider routing.

1. In Google AI Studio, choose or create a dedicated **PlayMint Visual Trial** project. In Google Cloud Console, open **Billing → My projects**, then link the test project to the prepaid account you funded. Confirm the association and available Prepay credit in AI Studio. [Google AI Studio billing](https://ai.google.dev/gemini-api/docs/billing)
2. Select that project in AI Studio **API keys**, create a new key, and restrict it to the **Generative Language API** in Google Cloud **APIs & Services → Credentials**. In the private Codex Cloud environment's secret settings, bind it as `GEMINI_API_KEY`. [Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key)
3. In the same private environment, set `PLAYMINT_VISUAL_TRIAL_GOOGLE_PROJECT_NUMBER` to the numeric project number on the Cloud project overview. Set `PLAYMINT_VISUAL_TRIAL_GOOGLE_BILLING_ACCOUNT` to `billingAccounts/` followed by the billing account ID shown in **Billing → Account management**.
4. Bind a short-lived access token as `PLAYMINT_VISUAL_TRIAL_GOOGLE_ACCESS_TOKEN` just before the run. Use the `https://www.googleapis.com/auth/cloud-platform.read-only` scope and a Google identity that can read the test project, look up its API key, and read its billing association. An administrator with the Google Cloud CLI can obtain the token with the two commands below from a private workstation. Enter credentials only in the environment's secret settings. [Google ADC setup](https://cloud.google.com/docs/authentication/set-up-adc-local-dev-environment) · [API key lookup](https://cloud.google.com/api-keys/docs/reference/rest/v2/keys/lookupKey) · [Project billing association](https://cloud.google.com/billing/docs/reference/rest/v1/projects/getBillingInfo)

```sh
gcloud auth application-default login --scopes=https://www.googleapis.com/auth/cloud-platform.read-only
gcloud auth application-default print-access-token
```

## Operator preflight

To prepare or resume the private ledger on the operator's machine, run the following with `TRIAL_ROOT` set to the private absolute output directory. Bootstrap retains the local ledger volume and credentials between runs. Its REST service is loopback-only, and Postgres has no published port. The smoke test reserves and releases a hold in a separate namespace and verifies that the ledger denies an over-cap request. It makes no Google requests.

```sh
node scripts/start-visual-trial-ledger.mjs "$TRIAL_ROOT/local-ledger"
node --env-file="$TRIAL_ROOT/local-ledger/ledger.env" scripts/test-visual-trial-local-ledger.mjs
PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT="$TRIAL_ROOT" \
  node --env-file="$TRIAL_ROOT/local-ledger/ledger.env" scripts/visual-trial.mjs \
  --verify-preflight --output-root "$TRIAL_ROOT"
```

1. Confirm the intended isolated project's API key belongs to a funded Gemini billing account. Use Google AI Studio **Projects** to verify the billing association, then **Billing and Spend** to check available Prepay credit and the paid tier for that account. The PlayMint ledger is an estimate and cannot verify its credit balance. The workspace has no verified access to that account, so the actual balance remains unknown. No checkout, credit purchase or production configuration change is part of this PR. [Google AI Studio billing](https://ai.google.dev/gemini-api/docs/billing)
2. Use an authorized private, non-production operator environment, an independently billed staging key, and a dedicated `visual-trial-*` namespace in an isolated Supabase ledger. The repository's approved policy is $4/day and $60/month, with 50% and 80% alerts. The preflight requires those exact caps, provider and global pause off, enough current headroom for the pair, and a successful private RPC response. The central ledger rechecks the caps for every dispatch. An unavailable or ambiguous ledger, pause, quota failure or invalid image stops the trial. A dispatched attempt without trustworthy usage remains booked for reconciliation.
3. Review the immutable pair with `node scripts/visual-trial.mjs`. The local bootstrap supplies `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PLAYMINT_AI_BUDGET_NAMESPACE`, and `PLAYMINT_VISUAL_TRIAL_SUPABASE_ORIGIN`. An independently verified staging installation may supply these via secret bindings instead. Keep production credentials and all trial credentials out of repositories, previews and logs.
4. Use a private, operator-owned absolute directory with no group or world permissions for `PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT`. Run `node scripts/visual-trial.mjs --verify-preflight --output-root "$PLAYMINT_VISUAL_TRIAL_OUTPUT_ROOT"` for read-only Google and ledger checks. The command confirms account association and active billing separately from the prepaid balance. The one-run directory lock is exclusive within this designated state directory. Retain the directory after a failure so an interrupted run cannot be automatically rerun.
5. The private command requires the matching approved plan ID in `PLAYMINT_VISUAL_TRIAL_APPROVAL` and as the `--dispatch-approved` argument. After approval and successful preflight, it keeps raw images, the request manifest, reference hash and ledger-style usage estimates privately. Record any unknown charges using reconciliation. No public API exposes the operation. There are no automatic retries or substitutions.

## Evaluation workflow

Open the preview-only `/gemini-trial-review` route to load each raw sheet into the browser. The form does not upload the artwork. Both arms use the existing sprite slicer, chroma cleanup, and technical QA. It records intended role and equipment separately from verified visual identity. Foot alignment and pixel bounds are measured. A reviewer must verify silhouette, actual equipment, side view, style, literal identity, hand/muzzle anchor, and collision alignment. Empty or unusable cells are excluded from the gameplay comparison.

The reviewer exports proposed 54×48 playtest textures with a common foot line. For the approved run, insert only reviewed cells into separate isolated copies of the existing Quest fixture kit. Retain the same 54×48 texture/collider contract and use the exact same seed, enemy roster, map, camera, scale, difficulty, and playback renderer. Capture before/after screenshots in the same scene positions on desktop and Android. Keep raw generations and normalized cells for comparison and record whether a rejected cell makes the arm inconclusive. The cheapest cast trial measures the appearance, differentiation and fit of enemy sprites. It cannot establish complete-scene quality, full-pipeline quality, or animation fidelity.

Stage 6 handoff records should preserve the original reference and approval, intended and verified identity, actual equipment, perspective, native dimensions, displayed proportions, foot line, facing, and reviewed limb and attack anchors. The browser report leaves fields that require human review blank.
