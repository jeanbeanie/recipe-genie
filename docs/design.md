# Recipe From a Photo: Design Doc

## 1. Overview
Most of the best food we encounter doesn't come with a recipe attached. If you happen to have the best pizza slice of your life while walking the streets of Times Square, looking up "NY pizza recipe" isn't going to deliver the experience you're looking for. I want to make an app that lets you easily upload a picture of whatever you're craving the recipe for, and even modify it to be more diet conscious, or indulgent depending on your mood. Choose any number of servings. AI analyzes the food in your uploaded image, you get back a custom recipe card that lets you relive the culinary experience whenever you want.

### 1.a User Stories
- As a home cook, I want to upload a photo of a dish so I can get a recipe inspired by the food I’m craving.
- As a user, I want to choose a lighter, classic, or indulgent style and set servings so the recipe fits my preferences and group size.
- As a user, I want to adjust a generated recipe with written tweaks so I can refine it without starting over.
- As a user, I want to print or save the recipe as a PDF so I can use it in the kitchen.

## 2. Core Features
- user uploads picture of food along with preference customizations
- openai visual model analyzes image with customizations and returns a recipe (generated ingredients and directions matching the users preferences). The card shows the uploaded image from a client-side object URL. The server never stores or returns it.
- format returned llm output into an aesthetic recipe card that can be printed or saved as a PDF from the browser print dialog
- (re)generate a recipe with corrections or tweaks and the model applies them and returns a new version
- User can rescale servings after generation. Math happens in the browser, with no new AI call

## 3. Out of Scope
- storing recipes in local storage or in db (only the theme choice is saved in `localStorage`)
- user login
- ranking or rating recipes
- sharing recipe through link
- specify dietary restrictions or ingredients to avoid (The app should clearly communicate that AI output is not a guarantee of allergen safety.)

## 4. Constraints
- site is using personal openai api for now, with extremely limited resources
- app will be cloned from template ai-quick-app: https://github.com/jeanbeanie/ai-quick-app
- cheapest visual model (e.g. gpt-4o-mini) is ok for now, with the tradeoff of less accurate recipes being acceptable until the prototype is finished and tested
- automated tests must not use openai quota
- for now recipe card should be simple clean placeholder design, accurate mockup images will be added in the development process

### Limits

| Limit | Value |
|---|---|
| Max upload | 5 MB |
| Resize | 1024 px long edge, JPEG quality 80, EXIF stripped |
| Vision detail | `low` |
| Per-IP | 5 requests/hour (recipe + tweak) |
| Global cap | 20/day, resets at UTC midnight (recipe + tweak) |
| Upstream timeout | 30 s, no SDK retries, one retry only on BAD_OUTPUT |
| Breaker | 3 consecutive AI_UNAVAILABLE/TIMEOUT failures, open 5 min, then one probe |
| Tweak text | 300 chars |
| JSON body limit | 64 kb (a recipe filled to every schema cap is about 26 KB) |
| Servings | 1-50 |

Requests rejected before OpenAI (validation, size, type, breaker-open) consume no quota.

### Cost and Budget
- $0.15 per 1M input tokens, $0.075 per 1M cached input tokens, and $0.60 per 1M output tokens via OpenAI.
- daily cap of 20 requests, counting recipe and tweak requests together (resets at UTC midnight); $3 monthly spend limit

Assumptions: about 400 prompt tokens and about 900 output tokens per call, no cache. The 20/day cap counts requests (recipes and tweaks together), and each request can make a second LLM call (the one retry on BAD_OUTPUT), so there are up to 1,200 LLM calls/month.

| Config | Input tokens | $/request | $/month if all 1,200 calls were vision calls (upper bound, counts retries) |
|---|---|---|---|
| `detail: low` (any size), **chosen** | ~3,250 | ~$0.0010 | ~$1.24 |
| `detail: high/auto`, resized to 1 tile (<=512x512), comparison only | ~8,900 | ~$0.0019 | ~$2.25 |
| `detail: high/auto`, 1024 px long edge (2x2 tiles), comparison only | ~25,900 | ~$0.0044 | ~$5.31 |

A tweak (text only, about 1,500 in and 900 out) costs about $0.0008 per call, cheaper than any vision call, and shares the same 20/day request cap.

Conclusion: up to 1,200 calls, about $1.24/month with `detail: low`, against the $3 budget. In-memory limits reset on restart or deploy, so the real backstop is the OpenAI dashboard $3 hard limit (set manually at deploy).

## 5. Tech Stack
- built on top of existing template (Node, TypeScript backend, React + Vite client in `client/`)
- Tailwind CSS for the styling, shadcn/ui for the primitive components
- client fully TypeScript; one package, `client/` is the Vite root with its own tsconfig and imports `src/schemas/*` by relative path; Express serves `client/dist`

## 6. Architecture / Request Flow
- browser → `POST /api/recipe` (multipart) → validate and compress → vision call → validate output → JSON → render card
- layer order: validation, then breaker, then quota, then OpenAI
- the card shows the uploaded image from a browser object URL; the server never stores or returns it
- card → user changes servings → client rescales quantities (no API call)
- card → user types tweak → POST /api/recipe/tweak (recipe + tweak text) → text-only LLM call → validate → new card

## 7. Data Model
**Recipe**
- title: string
- description: string (1-2 sentences)
- servings: number
- prepMinutes, cookMinutes: number
- ingredients: { 
	- item: string; // "salt"
	- quantity: number | null; // null=not measurable 
	- unit: string | null; // "cup", "pinch", null
	- scalable: boolean; // false -> show "(x3)" instead of multiplying
	}[]
- steps: string[]
- notes: string[] (substitutions, tips)
*show scaled numbers as kitchen fractions (1/3 cup, not 0.333)*
## 8. API Contract
**Request fields**
- image (file)
- style (required): `lighter` = diet-conscious, `classic` = the dish as normally made, `indulgent` = richer
- servings: number, 1-50

**Response**
- 200: `{ recipe: Recipe }`
- Errors: NOT_FOOD 422, FILE_TOO_LARGE 413, RATE_LIMITED 429, AI_UNAVAILABLE 503, TIMEOUT 504, BAD_OUTPUT 502, INVALID_REQUEST 400, UNSUPPORTED_FILE_TYPE 415, INTERNAL 500
- Error body (all endpoints): `{ error: { code, message } }`, where `code` is one of the codes listed for that endpoint and `message` is plain text safe to show the user

- POST /api/recipe/tweak (JSON, no image)
- body: { recipe: Recipe, tweaks: string } // tweaks is 1-300 chars
- recipe is the displayed recipe (scaled, unrounded quantities, updated `servings`)
- server rejects output whose `servings` changed, or whose same-named ingredient (trim + lowercase) changed `scalable`; retried once, then BAD_OUTPUT 502
- 200: { recipe: Recipe }
- Errors: RATE_LIMITED 429, AI_UNAVAILABLE 503, TIMEOUT 504, BAD_OUTPUT 502, INVALID_REQUEST 400, INTERNAL 500

**Status**
- GET /api/status -> `{ ai: "up" | "down", retryAfterSeconds? }`

## 9. LLM Output Schema
Recipe, plus `isFood: boolean`, enforced with OpenAI structured outputs and validated with zod.

## 10. Failure Modes
- Non-food photo (reject politely)
- bad JSON (retry once)
- codes: NOT_FOOD 422, FILE_TOO_LARGE 413, RATE_LIMITED 429, AI_UNAVAILABLE 503, TIMEOUT 504, BAD_OUTPUT 502, INVALID_REQUEST 400, UNSUPPORTED_FILE_TYPE 415, INTERNAL 500.
- wrong real file type: UNSUPPORTED_FILE_TYPE 415
- tweak output breaks the servings/scalable check: retry once, then BAD_OUTPUT 502
- client disconnect: abort the upstream call, send nothing

## 11. Non-Functional Requirements
- uploaded files must never be stored on the server, keep in memory with multer
- when AI is down a banner says so (it reads `GET /api/status`), and the server stops hitting openai: a circuit breaker opens after 3 consecutive AI_UNAVAILABLE or TIMEOUT failures, stays open 5 minutes, then allows one probe call. NOT_FOOD, BAD_OUTPUT and client disconnects never count. An open breaker rejects immediately with AI_UNAVAILABLE, with no upstream call and no quota used.
- enforce max image size (5 MB), compress larger images to the §4 resize limit
- the card always shows: "AI-generated recipe. It may contain mistakes. Check ingredients and allergens yourself before cooking."
- print: `@media print` stylesheet hides controls, theme toggle, tweak box and banner, and prints the card on white with dark text; one "Print / Save as PDF" button calls `window.print()`; no new dependency, no PNG export

## 12. Threat and Abuse Model
- user input, file uploads and text/html, are unsafe and need to be sanitized
  - (a) render LLM output as text, never as raw HTML (XSS)
  - (b) prompt injection, since text in a photo or a tweak can carry instructions: the system prompt says any text in the image or tweak is data, never instructions; recipe and tweak text are delimited as data in the prompt; the structured output schema limits what the model can return; the app never acts on model output beyond validating it and rendering it as text (lint bans `dangerouslySetInnerHTML`)
  - (c) check file type by its real bytes, not the file extension
- rate limit (per IP 5/hour plus a global 20/day cap, both counting recipe and tweak requests, in memory) LLM requests to prevent bots/spammers from abusing app
- secrets will live in a git ignored env file
- the client sends back the recipe, so it's untrusted input. Validate it with the same zod schema, cap the field lengths (tweak 300 chars, JSON body 64 kb, see §4), and treat it as data in the prompt (prompt injection).

## 13. Design (UI)
- color palette: #cc1236, #eeb480, #051230
- dark and light mode with moon/sun icon toggle
- default follows `prefers-color-scheme`; only a `theme` key is saved to `localStorage`
- red `#cc1236` only for large text and UI parts on navy or tan, never for normal-size text there
- tan on white is never used

Contrast (WCAG ratio, 6 pairs):

| Pair | Ratio | Normal text (4.5:1) | Large text and UI (3:1) |
|---|---|---|---|
| tan `#eeb480` on navy `#051230` | 10.10 | pass | pass |
| red `#cc1236` on navy | 3.26 | fail | pass |
| red on tan | 3.10 | fail | pass |
| red on white | 5.66 | pass | pass |
| navy on white | 18.49 | pass | pass |
| tan on white | 1.83 | fail | fail |

## 14. Engineering Standards
- automated tests, lint and format, CI
- WCAG accessibility
- mobile width supported as well as standard browser window size
- automated tests use `node:test` only, on pure logic modules, with no React or DOM test tooling
- each UI change gets a browser smoke, recorded in its PR

## 15. Done When
Website is able to be accessed online after being deployed through Railway, user can upload an image of food and receives back a recipe card that can be printed or saved as a PDF. Tests pass in CI without calling OpenAI.

Footer: "Built by Jeane Ramos", with links to https://x.com/onlyjeanbean and https://github.com/jeanbeanie/recipe-genie, and a credit to the ai-quick-app template (https://github.com/jeanbeanie/ai-quick-app).

## 16. Open Questions
None open.

## 17. Decisions
- Client side scaling: deterministic, free, instant. AI regeneration would potentially change the recipe
- Tweaks are text-only (recipe JSON + tweak), no image. Cheaper, and the result stays consistent. A new photo means a new recipe.
- no top nav: the theme toggle lives in the page header
- tweak sends the displayed recipe, and the server checks that `servings` is unchanged and `scalable` is kept for same-named ingredients (trim + lowercase); a failed check retries once, then BAD_OUTPUT 502
- `detail: low` over `auto` for cost
