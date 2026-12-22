import express, { type Express } from "express";
import { errorHandler } from "./middleware/errorHandler";
import type { RecipeLlm } from "./llm/recipeLlm";
import { createRecipeRouter } from "./routes/recipe.route";

export interface AppOptions {
  llm: RecipeLlm;
}

export function createApp({ llm }: AppOptions): Express {
  const app = express();

  // serve static files from public dir
  app.use(express.static("public"));
  // recipe routes
  app.use("/api/recipe", createRecipeRouter(llm));

  // turns every thrown error into the error body
  app.use(errorHandler);

  return app;
}
