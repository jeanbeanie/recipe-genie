import type { Recipe } from "../schemas/recipe.schema";

export const mockRecipe: Recipe = {
  title: "New York Style Pizza Slice",
  description: "...",
  servings: 2,
  prepMinutes: 10,
  cookMinutes: 20,
  ingredients: [
    { item: "bread flour", quantity: 2.5, unit: "cup", scalable: true },
    { item: "salt", quantity: 1, unit: "pinch", scalable: false },
    { item: "cheese", quantity: 2, unit: "cup", scalable: true },
    { item: "tomato sauce", quantity: 0.5, unit: "cup", scalable: true },
    { item: "black pepper, to taste", quantity: null, unit: null, scalable: false },
  ],
  steps: ["Do this", "Then this"],
  notes: ["Tip: Do not use instant yeast.", "Note: There is no way to eat this."],
};
