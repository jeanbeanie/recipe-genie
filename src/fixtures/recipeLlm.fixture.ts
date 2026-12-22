import type { GenerateRecipeInput, RecipeLlm } from "../llm/recipeLlm";
import type { Recipe } from "../schemas/recipe.schema";
import { mockRecipe } from "./recipe.fixture";

// Stateless stand-in model, wired by server.ts until P6 replaces it.
export const mockRecipeLlm: RecipeLlm = {
  generateFromImage: () => Promise.resolve(mockRecipe),
};

// Test double that remembers every call so tests can count them.
export class FakeRecipeLlm implements RecipeLlm {
  readonly calls: GenerateRecipeInput[] = [];

  generateFromImage(input: GenerateRecipeInput): Promise<Recipe> {
    this.calls.push(input);
    return mockRecipeLlm.generateFromImage(input);
  }
}
