import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { RecipeSchema } from "./schemas/recipe.schema";
import { createApp } from "./app";
import { FakeRecipeLlm } from "./fixtures/recipeLlm.fixture";

// style and servings as they travel in the multipart body
const ACCEPTED_REQUESTS = [
  { style: "lighter", servings: "4" },
  { style: "classic", servings: "4" },
  { style: "indulgent", servings: "4" },
  { style: "classic", servings: "1" },
  { style: "classic", servings: "50" },
];

for (const { style, servings } of ACCEPTED_REQUESTS) {
  test(`POST /api/recipe accepts style ${style} with ${servings} servings`, async (t) => {
    const llm = new FakeRecipeLlm();
    const server = createApp({ llm }).listen(0);
    t.after(() => server.close());
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;

    const body = new FormData();
    // fake bytes are fine: multer only checks the mimetype
    body.append("image", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "pizza.png");
    body.append("style", style);
    body.append("servings", servings);

    const response = await fetch(`http://localhost:${port}/api/recipe`, { method: "POST", body });

    assert.equal(response.status, 200);
    const json = await response.json();
    const parsed = RecipeSchema.safeParse(json.recipe);
    assert.ok(parsed.success, "response should match RecipeSchema");
    assert.equal(parsed.data.servings, Number(servings));
    assert.equal(llm.calls.length, 1);
  });
}

test("POST /api/recipe with 0 servings returns 400 error", async (t) => {
  const llm = new FakeRecipeLlm();
  const server = createApp({ llm }).listen(0);
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  const body = new FormData();
  // fake bytes are fine: multer only checks the mimetype
  body.append("image", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "pizza.png");
  body.append("style", "classic");
  body.append("servings", "0");

  const response = await fetch(`http://localhost:${port}/api/recipe`, { method: "POST", body });

  assert.equal(response.status, 400);
  const json = await response.json();
  assert.deepEqual(json, {
    error: { code: "INVALID_REQUEST", message: "servings must be a whole number from 1 to 50." },
  });
  assert.equal(llm.calls.length, 0);
});
