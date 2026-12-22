import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { RecipeSchema } from "./schemas/recipe.schema";
import { createApp } from "./app";
import { FakeRecipeLlm } from "./fixtures/recipeLlm.fixture";

test("POST /api/recipe with image + servings returns a valid recipe", async (t) => {
  const llm = new FakeRecipeLlm();
  const server = createApp({ llm }).listen(0);
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  const body = new FormData();
  // fake bytes are fine: multer only checks the mimetype
  body.append("image", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "pizza.png");
  body.append("servings", "4");

  const response = await fetch(`http://localhost:${port}/api/recipe`, { method: "POST", body });

  assert.equal(response.status, 200);
  const json = await response.json();
  const parsed = RecipeSchema.safeParse(json.recipe);
  assert.ok(parsed.success, "response should match RecipeSchema");
  assert.equal(parsed.data.servings, 4);
  assert.equal(llm.calls.length, 1);
});

test("POST /api/recipe with 0 servings returns 400 error", async (t) => {
  const llm = new FakeRecipeLlm();
  const server = createApp({ llm }).listen(0);
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  const body = new FormData();
  // fake bytes are fine: multer only checks the mimetype
  body.append("image", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }), "pizza.png");
  body.append("servings", "0");

  const response = await fetch(`http://localhost:${port}/api/recipe`, { method: "POST", body });

  assert.equal(response.status, 400);
  const json = await response.json();
  assert.deepEqual(json, {
    error: { code: "INVALID_REQUEST", message: "servings must be a whole number from 1 to 50." },
  });
  assert.equal(llm.calls.length, 0);
});
