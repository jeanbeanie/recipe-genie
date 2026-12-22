import express, { type Express, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { MAX_IMAGE_BYTES } from "./middleware/upload";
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

  // Multer error handling middleware
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({
        error:
          err.code === "LIMIT_FILE_SIZE"
            ? `Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024}MB).`
            : "Invalid upload.",
      });
      return;
    } // pass non-multer errors on to the Express default handler
    next(err);
  });

  return app;
}
