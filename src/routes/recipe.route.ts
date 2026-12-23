import { Router } from "express";
import { z } from "zod";
import { upload } from "../middleware/upload";
import { AppError } from "../errors/appError";
import type { RecipeLlm } from "../llm/recipeLlm";

const RecipeRequestSchema = z.object({
  servings: z.coerce.number().int().min(1).max(50),
});

export function createRecipeRouter(llm: RecipeLlm): Router {
  const router = Router();

  // POST /api/recipe
  router.post("/", upload.single("image"), async (req, res) => {
    // no file uploaded
    if (!req.file) {
      throw new AppError("INVALID_REQUEST", "no image file uploaded.");
    }

    const parsed = RecipeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("INVALID_REQUEST", "servings must be a whole number from 1 to 50.");
    }

    // success path
    const recipe = await llm.generateFromImage({
      image: { buffer: req.file.buffer, mimeType: req.file.mimetype },
      servings: parsed.data.servings,
    });
    res.json({ recipe: { ...recipe, servings: parsed.data.servings } });
  });

  return router;
}
