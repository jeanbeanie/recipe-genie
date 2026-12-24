import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";
import { AppError } from "./errors/appError";
import { FakeRecipeLlm } from "./fixtures/recipeLlm.fixture";
import type { RecipeLlm } from "./llm/recipeLlm";
import { MAX_IMAGE_BYTES } from "./config";
import { ErrorBodySchema, ErrorCodeSchema, type ErrorCode } from "./schemas/error.schema";

// independent copy of the spec in docs/design.md section 8 (not imported from HTTP_STATUS)
const EXPECTED_STATUS: Record<ErrorCode, number> = {
  NOT_FOOD: 422,
  FILE_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503,
  TIMEOUT: 504,
  BAD_OUTPUT: 502,
  INVALID_REQUEST: 400,
  UNSUPPORTED_FILE_TYPE: 415,
  INTERNAL: 500,
};

// independent copies of the request messages (not imported from the schema)
const STYLE_MESSAGE = "style must be one of lighter, classic or indulgent.";
const SERVINGS_MESSAGE = "servings must be a whole number from 1 to 50.";

const VALID_FIELDS = { servings: "4", style: "classic" };

async function startApp(t: TestContext, llm: RecipeLlm): Promise<string> {
  const server = createApp({ llm }).listen(0);
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return `http://localhost:${port}`;
}

function uploadForm(
  file: { field: string; bytes: number } | null,
  fields: Record<string, string> = VALID_FIELDS,
): FormData {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    body.append(name, value);
  }
  if (file !== null) {
    body.append(
      file.field,
      new Blob([new Uint8Array(file.bytes)], { type: "image/png" }),
      "pizza.png",
    );
  }
  return body;
}

function failingLlm(error: Error): RecipeLlm {
  return { generateFromImage: () => Promise.reject(error) };
}

async function expectError(
  response: Response,
  status: number,
  code: ErrorCode,
  message: string,
): Promise<void> {
  assert.equal(response.status, status);
  const json = await response.json();
  assert.deepEqual(json, { error: { code, message } });
  assert.ok(ErrorBodySchema.safeParse(json).success);
}

async function expectRejected(
  t: TestContext,
  fields: Record<string, string>,
  message: string,
): Promise<void> {
  const llm = new FakeRecipeLlm();
  const url = await startApp(t, llm);
  const response = await fetch(`${url}/api/recipe`, {
    method: "POST",
    body: uploadForm({ field: "image", bytes: 3 }, fields),
  });
  await expectError(response, 400, "INVALID_REQUEST", message);
  assert.equal(llm.calls.length, 0);
}

for (const code of ErrorCodeSchema.options) {
  test(`${code} is sent as ${EXPECTED_STATUS[code]}`, async (t) => {
    const url = await startApp(t, failingLlm(new AppError(code, `message for ${code}`)));
    const response = await fetch(`${url}/api/recipe`, {
      method: "POST",
      body: uploadForm({ field: "image", bytes: 3 }),
    });
    await expectError(response, EXPECTED_STATUS[code], code, `message for ${code}`);
  });
}

test("unknown thrown error returns 500 INTERNAL and leaks nothing", async (t) => {
  const logMock = t.mock.method(console, "error", () => undefined);
  const error = new Error("secret-detail at /srv/app/secret.ts");
  const url = await startApp(t, failingLlm(error));
  const response = await fetch(`${url}/api/recipe`, {
    method: "POST",
    body: uploadForm({ field: "image", bytes: 3 }),
  });
  await expectError(response, 500, "INTERNAL", "Something went wrong.");
  assert.equal(logMock.mock.callCount(), 1);
  assert.equal(logMock.mock.calls[0]?.arguments[0], error);
});

test("request without an image returns 400 INVALID_REQUEST", async (t) => {
  const llm = new FakeRecipeLlm();
  const url = await startApp(t, llm);
  const response = await fetch(`${url}/api/recipe`, { method: "POST", body: uploadForm(null) });
  await expectError(response, 400, "INVALID_REQUEST", "no image file uploaded.");
  assert.equal(llm.calls.length, 0);
});

test("image over the size limit returns 413 FILE_TOO_LARGE", async (t) => {
  const llm = new FakeRecipeLlm();
  const url = await startApp(t, llm);
  const response = await fetch(`${url}/api/recipe`, {
    method: "POST",
    body: uploadForm({ field: "image", bytes: MAX_IMAGE_BYTES + 1 }),
  });
  await expectError(response, 413, "FILE_TOO_LARGE", "Image is too large (max 5MB).");
  assert.equal(llm.calls.length, 0);
});

test("another multer rejection returns 400 INVALID_REQUEST", async (t) => {
  const llm = new FakeRecipeLlm();
  const url = await startApp(t, llm);
  const response = await fetch(`${url}/api/recipe`, {
    method: "POST",
    body: uploadForm({ field: "photo", bytes: 3 }),
  });
  await expectError(response, 400, "INVALID_REQUEST", "Invalid upload.");
  assert.equal(llm.calls.length, 0);
});

test("client error from static file serving is not turned into 500 INTERNAL", async (t) => {
  const logMock = t.mock.method(console, "error", () => undefined);
  // Express logs handed-off errors itself unless env is "test"; read when the app is created
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  t.after(() => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  });
  const url = await startApp(t, new FakeRecipeLlm());
  const response = await fetch(`${url}/index.html`, { headers: { Range: "bytes=99999999-" } });
  assert.equal(response.status, 416);
  assert.equal(logMock.mock.callCount(), 0);
});

test("request without a style returns 400 INVALID_REQUEST", async (t) => {
  await expectRejected(t, { servings: "4" }, STYLE_MESSAGE);
});

for (const style of ["spicy", "Classic", ""]) {
  test(`style "${style}" returns 400 INVALID_REQUEST`, async (t) => {
    await expectRejected(t, { servings: "4", style }, STYLE_MESSAGE);
  });
}

test("invalid style and invalid servings report both problems, style first", async (t) => {
  await expectRejected(
    t,
    { servings: "0", style: "spicy" },
    `${STYLE_MESSAGE} ${SERVINGS_MESSAGE}`,
  );
});

// missing servings is null: the field is left out of the request
for (const servings of ["51", "4.5", "abc", null]) {
  const label = servings === null ? "missing servings" : `servings ${JSON.stringify(servings)}`;
  test(`${label} returns 400 INVALID_REQUEST`, async (t) => {
    const fields = servings === null ? { style: "classic" } : { servings, style: "classic" };
    await expectRejected(t, fields, SERVINGS_MESSAGE);
  });
}

test("request without an image reports the image before anything else", async (t) => {
  const llm = new FakeRecipeLlm();
  const url = await startApp(t, llm);
  const response = await fetch(`${url}/api/recipe`, {
    method: "POST",
    body: uploadForm(null, { servings: "4" }),
  });
  await expectError(response, 400, "INVALID_REQUEST", "no image file uploaded.");
  assert.equal(llm.calls.length, 0);
});
