import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { RecipeSchema } from "./schemas/recipe.schema";
import app from "./app";

test("POST /api/generate-response without an image returns 400", async (t) => {
  // port 0 asks the OS for any free port
  const server = app.listen(0);
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  // a text field but no file
  const body = new FormData();
  body.append("textInput", "hello");

  const response = await fetch(`http://localhost:${port}/api/generate-response`, {
    method: "POST",
    body,
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Please select a PNG or JPEG image!" });
});

test("POST /api/recipe with image + servings returns a valid recipe", async (t) => {
  const server = app.listen(0);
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
});

test("POST /api/recipe with 0 servings returns 400 error", async (t) => {
  const server = app.listen(0);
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
  assert.deepEqual(json, { error: "servings must be a whole number from 1 to 50." });
});
