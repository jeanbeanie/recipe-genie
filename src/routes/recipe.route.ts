import { Router } from "express";
import { z } from "zod";
import { upload } from "../middleware/upload";
import { mockRecipe } from "../fixtures/recipe.fixture";

const RecipeRequestSchema = z.object({
  servings: z.coerce.number().int().min(1).max(50),
});

export const recipeRouter = Router();

// POST /api/recipe
recipeRouter.post("/", upload.single("image"), (req, res) => {
  // no file uploaded
  if (!req.file) {
    return res.status(400).json({ error: "no image file uploaded." });
  }

  const parsed = RecipeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "servings must be a whole number from 1 to 50." });
  }

  // success path
  res.json({ recipe: { ...mockRecipe, servings: parsed.data.servings } });
});
