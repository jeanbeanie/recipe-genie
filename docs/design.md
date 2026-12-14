# Recipe From a Photo: Design Doc

## Review notes (fix as you go, then delete this section)

- [ ] **Real numbers for limits:** max upload size (e.g. 5 MB), resize target (e.g. 1024px long edge), per-IP limit (e.g. 5/hour), request timeout (e.g. 30s).
- [ ] **Cost math:** estimate tokens per request (image + prompt + output), times 20/day times 30 days, and show it fits under $3/month.
- [ ] **"AI is down" mechanism:** e.g. a circuit breaker (after N failures, stop calling for X minutes) plus a `GET /api/status` endpoint the banner reads.
- [ ] **Prompt injection mitigation:** say how. The system prompt treats any text in the image as data, the strict schema limits the output, and the app never acts on model output beyond rendering it as text.
- [ ] **Safety disclaimer:** the card says the recipe is AI-generated and to double-check allergens.
- [ ] **Download/print mechanism:** print stylesheet vs export as an image (e.g. html-to-image).
- [ ] **Contrast check:** verify #cc1236 / #eeb480 against #051230 meet WCAG AA.

---

## 1. Overview
Most of the best food we encounter doesn't come with a recipe attached. If you happen to have the best pizza slice of your life while walking the streets of Times Square, looking up "NY pizza recipe" isn't going to deliver the experience you're looking for. I want to make an app that lets you easily upload a picture of whatever you're craving the recipe for, and even modify it to be more diet conscious, or indulgent depending on your mood. Choose any number of servings. AI analyzes the food in your uploaded image, you get back a custom recipe card that lets you relive the culinary experience whenever you want.

## 2. Core Features
- user uploads picture of food along with preference customizations
- openai visual model analyzes image with customizations and returns a recipe with the initial uploaded image, generated ingredients, and directions matching the users preferences
- format returned llm output into an aesthetic recipe card that can be downloaded or printed
- (re)generate a recipe with corrections or tweaks and the model applies them and returns a new version
- User can rescale servings after generation. Math happens in the browser, with no new AI call

## 3. Out of Scope
- storing recipes in local storage or in db
- user login
- ranking or rating recipes

## 4. Constraints
- site is using personal openai api for now, with extremely limited resources
- app will be cloned from template ai-quick-app: https://github.com/jeanbeanie/ai-quick-app
- cheapest visual model (e.g. gpt-4o-mini) is ok for now, with the tradeoff of less accurate recipes being acceptable until the prototype is finished and tested
- automated tests must not use openai quota
- for now recipe card should be simple clean placeholder design, accurate mockup images will be added in the development process

### Cost and Budget
- $0.15 per 1M input tokens, $0.075 per 1M cached input tokens, and $0.60 per 1M output tokens via OpenAI.
- daily cap of 20 requests, $3 monthly spend limit

## 5. Tech Stack
- built on top of existing template (Node, TypeScript backend, HTML/JavaScript frontend)
- Tailwind CSS for the styling, shadcn/ui for the primitive components
- client upgraded to fully TypeScript

## 6. Architecture / Request Flow
- browser → `POST /api/recipe` (multipart) → validate and compress → vision call → validate output → JSON → render card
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
- style: "lighter" | "classic" | "indulgent"
- servings: number

**Response**
- 200: `{ recipe: Recipe }`
- Errors (from failure modes): NOT_FOOD, TIMEOUT, BAD_OUTPUT, AI_UNAVAILABLE, RATE_LIMITED, FILE_TOO_LARGE

- POST /api/recipe/tweak (JSON, no image)
- body: { recipe: Recipe, tweaks: string } // tweaks max ~300 chars
- 200: { recipe: Recipe }
- Errors: RATE_LIMITED, AI_UNAVAILABLE, TIMEOUT and BAD_OUTPUT

## 9. LLM Output Schema
Recipe, plus `isFood: boolean`, enforced with OpenAI structured outputs and validated with zod.

## 10. Failure Modes
- Non-food photo (reject politely)
- bad JSON (retry once)
- codes: NOT_FOOD 422, FILE_TOO_LARGE 413, RATE_LIMITED 429, AI_UNAVAILABLE 503, TIMEOUT 504, BAD_OUTPUT 502.

## 11. Non-Functional Requirements
- uploaded files must never be stored on the server, keep in memory with multer
- when AI is down there needs to be a banner saying so, don't allow continuous hitting of openai api
- enforce max image size, compress larger images

## 12. Threat and Abuse Model
- user input, file uploads and text/html, are unsafe and need to be sanitized
  - (a) render LLM output as text, never as raw HTML (XSS)
  - (b) prompt injection, since text in a photo can carry instructions
  - (c) check file type by its real bytes, not the file extension
- rate limit (per IP plus a global daily cap) LLM requests to prevent bots/spammers from abusing app
- secrets will live in a git ignored env file
- the client sends back the recipe, so it's untrusted input. Validate it with the same zod schema, cap the field lengths, and treat it as data in the prompt (prompt injection).

## 13. Design (UI)
- color palette: #cc1236, #eeb480, #051230
- dark and light mode with moon/sun icon toggle

## 14. Engineering Standards
- automated tests, lint and format, CI
- WCAG accessibility
- mobile width supported as well as standard browser window size

## 15. Done When
Website is able to be accessed online after being deployed through Railway, user can upload an image of food and receives back a recipe card that can be downloaded or printed. Footer credits and links back to X profile and github repo. Tests pass in CI without calling OpenAI.

## 16. Open Questions
- is a top nav necessary or useful here, what would it have other than the theme toggle?

## 17. Decisions
- Client side scaling: deterministic, free, instant. AI regeneration would potentially change the recipe
- Tweaks are text-only (recipe JSON + tweak), no image. Cheaper, and the result stays consistent. A new photo means a new recipe.
