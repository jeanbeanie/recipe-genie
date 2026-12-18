# Recipe Genie: remaining work, sliced into PRs

Status: DRAFT v4 (applies review round 1, see section 8). Q1-Q12 settled, awaiting your go to start P0. No code written.
Source: `docs/design.md` + codebase read on 2026-12-17 (branch `docs/ai-plan`, base `main`).

## 1. How the code works today

- `src/app.ts`: Express 5 app, default export. Mounts `express.static("public")`, `/api/recipe` router, a **leftover template route** `POST /api/generate-response` (calls `src/generateResponse.ts`, free-text OpenAI call), and one multer error handler (413 on `LIMIT_FILE_SIZE`).
- `src/routes/recipe.route.ts`: `POST /api/recipe`. `upload.single("image")`, zod `RecipeRequestSchema` (servings only, no `style`), returns **`mockRecipe`** from `src/fixtures/recipe.fixture.ts`. No LLM call.
- `src/middleware/upload.ts`: multer `memoryStorage` (good: never on disk), 5 MB limit (comment says 10 MB), `fileFilter` trusts client `Content-Type` and silently drops mismatches (so a wrong type gives "no image file uploaded").
- `src/schemas/recipe.schema.ts`: `RecipeSchema` with length caps. No `isFood`, no error-code schema, no request schemas file.
- `src/config.ts`: template leftovers (`MODEL`, `INSTRUCTIONS`, `buildPrompt` = "What do you see in this image?").
- `src/generateResponse.ts`: `new OpenAI()` at import time, so importing `app` needs `OPENAI_API_KEY`. `package.json` test script injects `OPENAI_API_KEY=test-key` to cope.
- `src/app.test.ts`: 3 tests (node:test, port 0, real `fetch`). **`pnpm test` runs only `src/app.test.ts`**, so any new `*.test.ts` file would silently not run in CI.
- `public/index.html` + `public/script.js`: plain JS, inline CSS, `renderRecipe` builds DOM with `textContent` (XSS-safe). No Tailwind, no shadcn, no build step. Footer still links the template repo.
- CI (`.github/workflows/ci.yml`): format:check, lint (oxlint type-aware, deny-warnings), typecheck, test. Node 22.
- `tsx` is a **devDependency** but `pnpm start` uses it (Railway risk, see P21).

## 2. Findings that change the plan (evidence)

| # | Finding | Evidence | Effect |
|---|---|---|---|
| F1 | shadcn/ui is React-based; design says "HTML/JavaScript frontend" | design.md §5 vs repo | Q1: decides all UI slices and adds a build step |
| F2 | Image tokens dominate cost; the design's 1024px example is expensive | OpenAI vision docs: gpt-4o-mini = 2833 base + 5667/512px tile; `detail: low` = 2833 flat | Q3 settled `detail: low`; see cost table |
| F3 | red `#cc1236` on navy `#051230` = **3.26:1**, fails AA for normal text (needs 4.5) | computed (WCAG formula) | red only for large text / UI parts on dark; see contrast table |
| F4 | Structured outputs accept `minLength/maxLength/minimum/maximum/minItems/maxItems` on non-fine-tuned models | OpenAI structured-outputs doc ("not supported" list applies only to fine-tuned) | existing `RecipeSchema` likely usable as-is; `zodTextFormat` + zod 4 compat is **unverified**, P6 starts with a spike |
| F5 | Design lists 6 error codes but the app already emits 400s (no file, bad servings) and wrong-file-type has no code | design §8/§10 vs routes | P2 adds `INVALID_REQUEST` 400 and `UNSUPPORTED_FILE_TYPE` 415 (needs your OK) |
| F6 | `isFood` is in design §9 but not in schema | schema file | P6 adds `LlmRecipeSchema = RecipeSchema.extend({ isFood })` |
| F7 | OpenAI SDK defaults: long timeout, retries on | [INFERENCE from SDK docs, verify in P7] | P7 sets explicit timeout + `maxRetries: 0` (we own the retry) |
| F8 | In-memory rate limit / daily cap / breaker reset on every Railway restart or deploy | design | real backstop is OpenAI dashboard $3 hard limit (manual step in P21) |

### Cost (assumptions: ~400 prompt tokens, ~900 output tokens, no cache; the 20/day cap counts requests (recipes AND tweaks), and each request can make a second LLM call on BAD_OUTPUT, so there are up to 1,200 LLM calls/month in total)

| Config | Input tokens | $/request | $/month if all 1,200 calls were vision calls (upper bound, counts retries) |
|---|---|---|---|
| `detail: low` (any size), **chosen (Q3)** | ~3,250 | ~$0.0010 | ~$1.24 |
| `detail: high/auto`, resized so 1 tile (<=512x512) | ~8,900 | ~$0.0019 | ~$2.25 |
| `detail: high/auto`, 1024px long edge (2x2 tiles), comparison only | ~25,900 | ~$0.0044 | ~$5.31 |

A tweak (text only, ~1,500 in + ~900 out = ~$0.0008) is cheaper than any vision call, and tweaks share the same 20/day request cap, so a mix of recipes and tweaks never exceeds the all-vision figure. With the chosen config the monthly spend is at most ~$1.24 (up to 1,200 calls, retries included) against the $3 budget. The other rows are for comparison only; P6 replaces the template's `detail: "auto"`.

### Contrast (WCAG ratio)

| Pair | Ratio | AA normal (4.5) | AA large/UI (3.0) |
|---|---|---|---|
| tan `#eeb480` on navy | 10.10 | pass | pass |
| red `#cc1236` on navy | 3.26 | **fail** | pass |
| red on tan | 3.10 | **fail** | pass |
| red on white | 5.66 | pass | pass |
| navy on white | 18.49 | pass | pass |
| tan on white | 1.83 | **fail** | **fail** |

## 3. Approaches for the biggest fork (frontend stack)

| | A. React + Vite + Tailwind + shadcn in `client/` | B. Vanilla TS + Tailwind CLI, no shadcn | C. Keep `public/` JS, only restyle |
|---|---|---|---|
| Matches design §5 | yes | partly (drops shadcn) | no |
| Build step on Railway | yes | yes (CSS + tsc/esbuild) | no |
| Component tests | possible (extra tooling) | DOM only | none |
| Hand-written UI | little | all primitives | all |
| Recommendation | **yes** | fallback | no ("fully TypeScript" fails) |

## 4. Limits (settled ones marked)

| Limit | Proposed | Where it lives |
|---|---|---|
| Max upload | 5 MB (already) | `src/config.ts` constants, shared with client |
| Resize target | 1024 px long edge, JPEG q80, EXIF stripped (settled Q3) | P5 |
| Vision detail | `low` (settled Q3, about $1.24/month with retries) | P6 |
| Per-IP | 5 / hour, counts recipe + tweak, only calls that would reach OpenAI (settled Q4) | P9 |
| Global cap | 20 / day, resets at UTC midnight, counts recipe + tweak (settled Q4) | P9 |
| Request timeout | 30 s, `maxRetries: 0`, retry-once only on BAD_OUTPUT | P7 |
| Breaker | 3 consecutive AI_UNAVAILABLE/TIMEOUT -> open 5 min -> one probe (settled Q10); NOT_FOOD, BAD_OUTPUT never count | P10 |
| Tweak text | 300 chars; JSON body limit 64 kb (a recipe filled to every `RecipeSchema` cap is about 26 KB) | P8 |
| Servings | 1-50 (already) | schema |

## 5. Slices (one PR each, ~200 lines is a guide, not a limit)

Order is a dependency order; run strictly one PR at a time. Every PR: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` green; no test touches OpenAI.

### Phase 0: foundation

**P0. Resolve design.md review notes** (docs only)
- Problem: 7 unchecked review notes; numbers and mechanisms undecided.
- Done when: notes section deleted; §4/§8/§11/§12 hold the limits, cost math (the corrected table above), breaker mechanism, injection mitigation, disclaimer text, print approach and contrast result from sections 2 and 4 above; §5 says React + Vite + Tailwind + shadcn/ui in `client/` with a fully-TypeScript client, replacing "HTML/JavaScript frontend" (Q1/Q2); §2 and §6 say the card shows the uploaded image from a client-side object URL, the server never stores or returns it; §16 top-nav question closed as out of scope (the theme toggle lives in the page header, no nav; my decision, change it in review); §8/§10 error list gains INVALID_REQUEST 400, UNSUPPORTED_FILE_TYPE 415, INTERNAL 500 (Q7); §17 Decisions records the tweak-sends-displayed-recipe rule and its servings/scalable check (Q9).
- Out of scope: any code.
- Checks: every settled decision Q1-Q12 and every code constant introduced later is traceable to a design.md line; no section of design.md still contradicts the plan.

**P0b. Remove template leftovers**
- Problem: the template route `POST /api/generate-response`, `src/generateResponse.ts` and the template `src/config.ts` are dead weight. `generateResponse.ts` calls `new OpenAI()` at import, so P1's "tests pass with `OPENAI_API_KEY` unset" cannot hold until they are gone. Only `app.ts` imports `generateResponse.ts` and only `generateResponse.ts` imports `config.ts` (grep-verified); `public/` does not call the route.
- Done when: the route, `src/generateResponse.ts` and `src/config.ts` are deleted; the first test in `src/app.test.ts` (it posts to `/api/generate-response`) is deleted (there is no config test); the multer error handler stays (it also serves `/api/recipe`, P2 migrates it); the `openai` dependency stays for P6.
- Out of scope: anything else.
- Checks: the remaining 2 tests pass; a search for `generate-response`, `generateResponse` and `buildPrompt` finds nothing; format, lint, typecheck green.

**P1. Test harness + LLM seam**
- Problem: no way to inject a fake LLM into the app; the test script runs one file only and sets a dummy API key.
- Done when: `createApp({ llm })` (or equivalent) with a `RecipeLlm` interface in `src/llm/` holding only the vision-generation method the existing route needs (no tweak method: P8 adds it once its signature is known); `src/fixtures/` holds a fake that returns `mockRecipe` and records calls; `server.ts` wires that mock until P6 swaps in OpenAI (behaviour unchanged); no module constructs an OpenAI client at import time; `test` script globs `src/**/*.test.ts` and no longer sets a dummy key; the 2 remaining tests pass unchanged in behaviour; `MAX_IMAGE_BYTES` comment fixed.
- Out of scope: real OpenAI implementation (P6), tweak method (P8).
- Checks: (1) `pnpm test` passes with `OPENAI_API_KEY` unset; (2) a new throwaway `foo.test.ts` is picked up by CI; (3) fake LLM records calls so later slices can assert "LLM not called".

**P2. Error contract**
- Problem: errors are ad hoc `{ error: string }`; design codes do not exist.
- Done when: `src/schemas/error.schema.ts` (zod enum of codes + body `{ error: { code, message } }`), `AppError`, one error middleware mapping NOT_FOOD 422, FILE_TOO_LARGE 413, RATE_LIMITED 429, AI_UNAVAILABLE 503, TIMEOUT 504, BAD_OUTPUT 502, plus INVALID_REQUEST 400, UNSUPPORTED_FILE_TYPE 415, INTERNAL 500 (settled Q7); existing routes + multer handler migrated; `public/script.js` reads `error.message`.
- Out of scope: new failure sources.
- Checks: table-driven test code -> status; each existing error test updated; unknown thrown error -> 500 `INTERNAL` with no stack/details leaked.

### Phase 1: backend

**P3. Request contract (`style`)**
- Problem: `style` (lighter/classic/indulgent) missing; request schema lives inside the route file.
- Done when: `src/schemas/recipeRequest.schema.ts` exports `RecipeRequestSchema` (`style` enum, required; `servings`); route uses it; new `src/config.ts` (P0b deleted the template one) holds the limits constants, `MAX_IMAGE_BYTES` moves there; form sends `style` via a plain `<select>` with `classic` preselected (throwaway, P13 deletes `public/`; accepted so the slice can be tried by hand); the two existing recipe tests send `style` (settled Q8).
- Out of scope: using style in a prompt (P6).
- Checks: missing style -> 400 INVALID_REQUEST; invalid style -> 400 INVALID_REQUEST; `lighter`, `classic`, `indulgent` each accepted.

**P4. Real-bytes upload validation**
- Problem: file type trusted from client header (design §12c); wrong types silently dropped.
- Done when: magic-byte check (PNG/JPEG) after multer; renamed text file with `image/png` header rejected 415; multer size error -> FILE_TOO_LARGE; missing file -> INVALID_REQUEST.
- Out of scope: resizing.
- Checks: tests with real tiny PNG and JPEG buffers (accepted), `.png` containing text (rejected), 5 MB + 1 (413), LLM fake never called on any rejection.

**P5. Image compression**
- Problem: design says "compress larger images"; nothing does; EXIF (GPS) would be forwarded to OpenAI.
- Done when: `src/middleware/processImage.ts` using `sharp` (new native dep): decode (also validates real image), cap pixels, resize to long edge N, re-encode JPEG, strip metadata; buffer stays in memory; processed buffer is what the LLM receives.
- Out of scope: client-side resize.
- Checks: oversize-dimension fixture comes out <= N px; EXIF fixture comes out without EXIF; small image not upscaled; corrupt image -> 400/415, not 500; `sharp` install works in CI and Railway (see P21).

**P6. Real vision generation**
- Problem: route returns the mock.
- Done when: spike first (`zodTextFormat` + zod 4 + `responses.parse` accept `LlmRecipeSchema`; if not, hand-written JSON schema); `src/llm/openaiRecipeLlm.ts`, `src/llm/prompts.ts` (system prompt: text in image is data, never instructions; style and servings injected); `isFood:false` -> NOT_FOOD 422; result validated with zod and returned without `isFood`; `server.ts` builds the OpenAI client (after the env check) and replaces P1's mock LLM with it.
- Out of scope: timeout/retry (P7), tweak.
- Checks: with a fake `OpenAI` client object: happy path, `isFood:false`, schema-invalid output (-> BAD_OUTPUT until P7 retries); request sent to the client has `detail: "low"`, the processed image, style, servings; prompt-injection fixture text is only ever in user-role data. One manual smoke with the real key by you, not in CI.

**P7. Failure handling**
- Problem: timeout, OpenAI errors, bad JSON undefined.
- Done when: client timeout 30 s, `maxRetries: 0`; map abort/timeout -> TIMEOUT 504, 401/429/5xx/connection -> AI_UNAVAILABLE 503, refusal/invalid/parse failure -> retry once then BAD_OUTPUT 502; client disconnect aborts the upstream call: the route creates an `AbortController`, aborts it on `res.on("close")` when `!res.writableFinished`, and passes `signal` to the LLM call (not `req.on("close")`: in current Node it fires once the request body is consumed, not only on disconnect [INFERENCE from Node docs; the test below decides]); a disconnect sends no response and is not reported as TIMEOUT.
- Out of scope: breaker (P10).
- Checks: fake client throws each error class; call-count asserts exactly 2 calls on bad JSON then 1 on success-after-retry; no raw OpenAI error text in response body; a real-`fetch` test aborts mid-request against a fake LLM that waits on its `signal` and the fake sees `signal.aborted === true`; a normally completed request never aborts.

**P8. Tweak endpoint**
- Problem: `POST /api/recipe/tweak` missing.
- Done when: `src/schemas/tweak.schema.ts` `{ recipe: RecipeSchema, tweaks: string 1..300 }`; `express.json({ limit })` scoped to this route; `RecipeLlm` gains `tweak(recipe, tweaks, { signal })`, a text-only call (signature added here, not guessed in P1); recipe and tweak text delimited as data in prompt; output validated with `RecipeSchema`; same error mapping and disconnect abort as P7. Invariant check on the model output (settled Q9): `servings` must equal the input `servings` (the load-bearing check), and every output ingredient whose `item` equals an input ingredient's `item` after trim + lowercase must keep that ingredient's `scalable` flag. Rephrased, renamed or new ingredients ("all-purpose flour" to "flour") are unconstrained, so the item check is a light safety net, not a guarantee. A violation is treated as BAD_OUTPUT (shares P7's retry-once, then 502), never shown as a card.
- Out of scope: UI.
- Checks: a body over 64 KB -> 413; a recipe filled to every `RecipeSchema` cap (about 26 KB of ASCII) plus a 300-char tweak is accepted, not 413; 301-char tweak 400; recipe with 501-char step 400; fake LLM receives no image part; injected "ignore previous instructions" tweak still yields only schema-valid output; fake LLM returning changed `servings` -> retried once then 502 BAD_OUTPUT; fake returning a flipped `scalable` on an ingredient whose `item` matches after trim + lowercase (` Flour ` vs `flour`) -> same; fake returning "flour" for input "all-purpose flour" with any `scalable` -> accepted; fake adding a new ingredient with any `scalable` -> accepted.

**P9. Rate limits**
- Problem: no abuse protection (design §12).
- Done when: `express-rate-limit` per IP on both LLM routes, plus `src/middleware/dailyCap.ts` (in-memory, injectable clock); `trust proxy` set from env for Railway; 429 RATE_LIMITED with `Retry-After`; quota is consumed immediately before the upstream call. Requests rejected earlier never consume it: validation 400, 413, 415, and breaker-open rejections from P10 (Q4). Calls that reach OpenAI and fail (timeout, 5xx) do consume it.
- Out of scope: persistence across restarts.
- Checks: with tiny limits (set via `createApp` options) the N+1th call is 429 and LLM fake call-count stays N; cap resets at next UTC day with fake clock; `X-Forwarded-For` honoured only when trust-proxy on; a 400 and a 415 leave both counters unchanged; a fake LLM failure with AI_UNAVAILABLE still consumes one unit.

**P10. AI-down breaker + status**
- Problem: banner and "don't hammer OpenAI" need server state.
- Done when: `src/services/circuitBreaker.ts` (injectable clock; closed/open/half-open), wrapped around the LLM; layer order is validation -> breaker -> quota (P9) -> OpenAI, so breaker-open rejections (immediate AI_UNAVAILABLE, no upstream call) never count toward 5/hour or 20/day (Q4); `GET /api/status` -> `{ ai: "up" | "down", retryAfterSeconds? }`.
- Out of scope: banner UI.
- Checks: fake clock: 3 failures open, call-count frozen during open window, one probe after window, success closes; NOT_FOOD/BAD_OUTPUT do not trip it; client-disconnect aborts do not count as failures; with the breaker open the per-IP and daily counters are unchanged; status reflects state.

### Phase 2: frontend (assumes Q1 = option A; if not, P11-P20 are re-cut)

**P11. Client scaffold**
- Problem: no TS client, no Tailwind, no build.
- Done when: `client/` Vite + React + TS + Tailwind; dev proxy `/api`; `pnpm build`; Express serves `client/dist`; CI adds client typecheck + build; the `test` script glob is extended to also run `client/**/*.test.ts` (P1's glob covers `src/` only, so client tests would otherwise be silently skipped); `public/` removed only after P13.
- Layout (settled Q2): single package, `client/` is the Vite root with its own `client/tsconfig.json` (DOM + JSX); root `tsconfig.json` gets an `include` that excludes `client/`; client imports `../src/schemas/*.schema.ts` by relative path; CI adds a client typecheck step.
- Checks: `pnpm build && pnpm start` serves the page; CI green; Prettier covers `client/`; shared schema import resolves in both `tsc` runs; P11 adds one real test, `client/src/lib/sharedSchema.test.ts`, that imports `RecipeSchema` and `mockRecipe` from `src/` and parses it, and `pnpm test` output lists that test (a deliberately failing client test, not committed, turns `pnpm test` red).

**P12. Theme + shadcn base**
- Done when: palette tokens (light/dark), shadcn init (Button, Input, Select, Textarea, Card), sun/moon toggle (defaults to `prefers-color-scheme`, saves only a `theme` key to `localStorage`, sets the class before first paint; settled Q11), pure `contrast.test.ts` asserting token pairs meet AA for the documented uses.
- Checks: contrast test fails if a token changes below AA; toggle keyboard-operable with `aria-label`.

**P13. Upload form**
- Done when: React form (image picker + preview, style select with `classic` preselected, servings 1-50), client-side type/size checks from shared constants, submit to `/api/recipe`, loading state, error messages by code (all 9 codes); replaces `public/script.js`/`index.html`; `label=` invalid attribute gone.
- Checks: each error code renders its message; submit disabled while pending; labels associated.

**P14. Recipe card**
- Done when: `RecipeCard` renders title/description/times/ingredients/steps/notes as text only; shows the user's uploaded image via object URL (server never returns it); AI-generated + allergen disclaimer; lint rule bans `dangerouslySetInnerHTML`.
- Checks: a recipe containing `<img onerror=...>` renders as literal text; disclaimer always present.

**P15. Fraction scaling lib (pure)**
- Done when: `scaleIngredient(ing, from, to)` + `formatQuantity`; kitchen fractions (1/8, 1/4, 1/3, 1/2, 2/3, 3/4, mixed numbers); `scalable:false` -> "(x3)" style; `quantity:null` untouched.
- Checks (node:test, table-driven): 0.5 cup x 2/3 -> 1/3 cup; 2.5 -> "2 1/2"; tiny values; 1->50 servings; no float noise like 0.333; unit stays.

**P16. Servings stepper**
- Done when: card has servings control (1-50) driving P15; no network call.
- Checks: `fetch` spy proves zero calls on change; heading/prep times unchanged.

**P17. Tweak UI**
- Done when: textarea with 300 counter, submit to `/api/recipe/tweak` with the currently displayed recipe (scaled, unrounded quantities and updated `servings`; settled Q9), replaces card at the same servings, error display, loading state.
- Checks: >300 blocked client-side and server-side; sent body validates against the shared tweak schema; with servings scaled 4 -> 6 the sent body has `servings: 6` and scaled quantities (pure `buildTweakBody` function tested with node:test).

**P18. Print + download**
- Done when: print stylesheet (`@media print`: hide controls, theme toggle, tweak box, banner; card on white with dark text) plus one "Print / Save as PDF" button calling `window.print()`; no new dependency, no PNG export (settled Q6).
- Checks: browser print preview shows only the card, in light and dark mode; Save as PDF produces a legible file.

**P19. AI-down banner + rate-limit messaging**
- Done when: banner (`role="status"`) driven by `GET /api/status` on load and after 503/429; submit disabled when down; RATE_LIMITED shows retry time from `Retry-After`.
- Checks: stub status `down` -> banner + disabled; `up` -> none.

**P20. Footer, a11y, mobile**
- Done when: footer "Built by Jeane Ramos" with links to https://x.com/onlyjeanbean, https://github.com/jeanbeanie/recipe-genie and the ai-quick-app template credit (settled Q12); skip link, focus rings, headings order; 360 px width usable; axe or manual WCAG checklist recorded in the PR.
- Checks: keyboard-only run through upload -> card -> tweak; no horizontal scroll at 360 px.

### Phase 3: ship

**P21. Railway deploy**
- Done when: build + start commands work in production (no `tsx watch`; confirm `tsx`/`sharp` available at runtime or move to `dependencies`); `PORT`, `OPENAI_API_KEY` as Railway variables; `GET /api/status` as healthcheck; `trust proxy` set; README runbook; OpenAI dashboard hard limit $3 set by you; helmet/CSP if not already added.
- Checks: production URL: upload real food photo -> card -> tweak -> rescale -> print; non-food photo -> polite rejection; headers inspected.

## 6. Testing plan for the hard rules

| Rule | Test |
|---|---|
| Tests must not use OpenAI quota | P1: suite passes with `OPENAI_API_KEY` unset; only the injected fake can answer |
| Files never stored | P4/P5: processed buffer passes through memory only; test lists tmp dir before/after upload [INFERENCE: cheap proxy for "never on disk"] |
| Real bytes, not extension | P4 |
| LLM output is text, never HTML | P14 |
| Prompt injection | P6/P8 fixtures |
| Client recipe is untrusted | P8 |
| Rate limit + daily cap | P9 |
| Don't hammer OpenAI when down | P10 |
| Scaling makes no AI call | P16 |
| Contrast AA | P12 |
| Abort on client disconnect | P7: real-`fetch` abort test, fake LLM sees the aborted signal |
| Client tests actually run in CI | P11: `pnpm test` lists `client/**` tests |
| Breaker-open requests cost no quota | P10: counters unchanged while open |

## 7. Open questions

Defaults I chose without asking (change any of them during your review):
- `public/` is deleted in P13, when the React form replaces it (not earlier).
- A Q9 invariant violation (changed `servings`, flipped `scalable`) retries once, then returns BAD_OUTPUT 502, the same as bad JSON.
- "scalable flags kept" means: an output ingredient whose `item` equals an input ingredient's `item` after trim + lowercase keeps its `scalable`; rephrased, renamed or new ingredients are unconstrained. It is a light safety net; the `servings` check is the one that matters.
- Security headers (helmet/CSP) land in P21; `dangerouslySetInnerHTML` is lint-banned from P14.
- `docs/plan.md` stays untracked until you say how to commit it (suggest including it in the P0 PR).
- P0b (remove template leftovers) runs before P1, because import-time `new OpenAI()` blocks P1's "tests pass without a key" check.
- Design §16 top-nav: closed as out of scope in P0 (no nav; theme toggle in the header).

No other open questions.

## 8. Grill log

- Q1 (settled): frontend is React + Vite + Tailwind + shadcn in `client/`. Adds a client build to CI and Railway.
- Q2 (settled): one package, no workspace; `client/` imports `src/schemas/*` directly.
- Q3 (settled): `detail: "low"`, 1024 px long edge, JPEG q80. Revisit only if P6 manual smoke shows recipes too inaccurate.
- Q4 (settled): recipe and tweak endpoints both count toward 5/hour per IP and 20/day global (UTC); requests rejected before OpenAI are free.
- Q5 (settled): client tests use `node:test` only, on pure `.ts` logic modules (no React/CSS imports) so `tsx --test` runs them. Components stay thin; each UI PR records a browser smoke in its description. No vitest, jsdom or Playwright.
- Q6 (settled): print stylesheet plus a "Print / Save as PDF" button, no PNG export, no dependency.
- Q7 (settled): extra codes INVALID_REQUEST 400, UNSUPPORTED_FILE_TYPE 415, INTERNAL 500; record them in design.md in P0.
- Q8 (settled): `style` required at the API (400 INVALID_REQUEST if missing or invalid); the form preselects `classic`. Meanings (my reading of design §1, to be written into the P6 prompt): `lighter` = diet-conscious, `classic` = the dish as normally made, `indulgent` = richer.
- Q9 (settled): tweak sends the displayed (scaled, unrounded) recipe. Your addition: after the response, server validates `servings` unchanged and `scalable` flags kept, else error. Detail in P8.
- Q10 (settled): breaker opens after 3 consecutive AI_UNAVAILABLE/TIMEOUT failures, stays open 5 minutes, then allows one probe; NOT_FOOD and BAD_OUTPUT never count.
- Q11 (settled): persist the theme choice only (default to OS setting); recipes never stored.
- Q12 (settled): footer "Built by Jeane Ramos" with the X link https://x.com/onlyjeanbean, the repo link https://github.com/jeanbeanie/recipe-genie and the ai-quick-app template credit.

Review round 1 (v4):
- Cost table: rewritten. The 20/day cap covers recipes and tweaks, so worst case is 600 vision calls at ~$0.62/month with `detail: low`; the "~11% margin" claim and the extra tweak line were deleted.
- P0: now also updates §5, §2/§6, §16 and §17.
- Client tests in CI: P11 extends the test glob and adds a real client test.
- P8: item match now uses trim + lowercase; documented as a light net, `servings` is the key check.
- P6 split: deleting template code is now P0b, before P1. The reviewer's "no test exists" note was half right: there is no config test, but the legacy route has a test (first test in `src/app.test.ts`, lines 8-26), which P0b deletes.
- P7: abort upstream call on client disconnect.
- P9/P10: breaker-open rejections do not consume quota (follows Q4), written into both.
- P3 `<select>` throwaway accepted. P1's `RecipeLlm` has no tweak method; P8 adds it.

Review round 2 (PR feedback on P0):
- JSON body limit: 16 kb -> 64 kb. The schema caps allow a recipe of about 26 KB (computed from the max field lengths in `src/schemas/recipe.schema.ts`), so 16 kb would 413 a valid recipe. P8 gains a check for it.
- Cost: one retry on BAD_OUTPUT doubles upstream calls, so the worst case is up to 1,200 calls, about $1.24/month (was 600 calls, $0.62). The two comparison rows follow ($2.25, $5.31).
- Habit: test every number a doc states against the code it governs.
