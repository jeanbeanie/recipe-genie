import { Router } from "express";
import { upload } from "../middleware/upload";
import { AppError } from "../errors/appError";
import type { RecipeLlm } from "../llm/recipeLlm";
import { RecipeRequestSchema } from "../schemas/recipeRequest.schema";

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
      // every issue carries its own field's message, in field order
      const message = parsed.error.issues.map((issue) => issue.message).join(" ");
      throw new AppError("INVALID_REQUEST", message);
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
