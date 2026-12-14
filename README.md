# AI Quick App

A small web app that sends an image and a short text to an OpenAI vision model and shows the answer on the page. Meant as a starting point you can clone and adapt.

## How it works

1. You pick an image (PNG or JPEG) and type some text in the browser. The page shows a preview of the image.
2. The page posts both to `POST /api/generate-response`.
3. The server (Express + multer) receives the image in memory, sends it with your text to OpenAI (`gpt-4o-mini`, Responses API), and returns the answer as JSON.
4. The image is never written to disk. It is discarded when the request ends.

## Requirements

- Node.js (developed on v22)
- [pnpm](https://pnpm.io)
- An [OpenAI API key](https://platform.openai.com/api-keys)

## Setup

```sh
pnpm install
cp .env.example .env
```

Open `.env` and set your key:

```
OPENAI_API_KEY=your-key-here
```

## Run

```sh
pnpm dev
```

Then open http://localhost:3000. To use a different port, set `PORT` in `.env`.

## Type checking

```sh
pnpm typecheck
```

Runs `tsc` with `noEmit`, so it only reports type errors and writes no files. The app runs through [tsx](https://tsx.is), which is why imports have no file extensions (`tsconfig.json` uses `"module": "preserve"`). Running the files with plain `node` would need `.js` extensions on every relative import.

## Linting

```sh
pnpm lint
```

Runs [oxlint](https://oxc.rs) with type-aware rules (the type-aware part is [tsgolint](https://github.com/oxc-project/tsgolint)). Any warning makes the command fail. The settings are in `.oxlintrc.json`.

## Tests

```sh
pnpm test
```

Runs the tests with Node's built-in test runner, through [tsx](https://tsx.is). The tests call the app directly on a free port and use a dummy `OPENAI_API_KEY`, so they never call OpenAI and need no `.env` file.

## CI

GitHub Actions runs `pnpm lint`, `pnpm typecheck` and `pnpm test` on every pull request and on every push to `main`. The workflow is `.github/workflows/ci.yml`.

## Make it your own

| To change | Edit |
|---|---|
| The model, instructions or prompt sent to OpenAI | `config.ts` |
| How the image and prompt are sent to OpenAI | `generateResponse.ts` |
| The API route and upload handling | `app.ts` |
| The port and server start | `server.ts` |
| Page text, layout and styles | `public/index.html` |
| What the page does on submit | `public/script.js` |

## API

The page sends a `multipart/form-data` `POST` to `/api/generate-response` with an `imageInput` file (PNG or JPEG) and an optional `textInput` string. Every response is JSON:

| Status | Body | When |
|---|---|---|
| 200 | `{ "text": "..." }` | The model answered |
| 400 | `{ "error": "Please select a PNG or JPEG image!" }` | No file, or not a PNG or JPEG |
| 400 | `{ "error": "Invalid upload." }` | The file was sent under a field name other than `imageInput` |
| 413 | `{ "error": "Image is too large (max 10MB)." }` | The file is over the size limit (`MAX_IMAGE_BYTES` in `app.ts`) |
| 500 | `{ "error": "Something went wrong generating the response." }` | The OpenAI request failed, details are in the server log |

Example:

```sh
curl -F "textInput=What colour is this?" \
     -F "imageInput=@photo.jpg;type=image/jpeg" \
     http://localhost:3000/api/generate-response
```

## Notes

- Images you upload are sent to OpenAI. Every request is billed to your API key.
- There is no login or rate limit. Uploads are limited to 10 MB, allowed types PNG or JPEG. Add login and rate limiting before putting the app on the public internet.
- Each request holds its image in memory (up to 10 MB), so many simultaneous uploads use more RAM.
- Keep your `.env` file private. It is already listed in `.gitignore`.

## License

[ISC](LICENSE)
