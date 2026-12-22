import type { Recipe } from "../schemas/recipe.schema";

// What the route hands to the model: the uploaded image and the requested servings.
export interface GenerateRecipeInput {
  image: { buffer: Buffer; mimeType: string };
  servings: number;
}

// The only way the app talks to a model.
export interface RecipeLlm {
  generateFromImage(input: GenerateRecipeInput): Promise<Recipe>;
}
