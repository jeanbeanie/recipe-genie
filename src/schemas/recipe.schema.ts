import { z } from "zod";

export const IngredientSchema = z.object({
  item: z.string().min(1).max(100),
  quantity: z.number().positive().nullable(),
  unit: z.string().max(20).nullable(),
  scalable: z.boolean(),
});

export const RecipeSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  servings: z.number().int().min(1).max(50),
  ingredients: z.array(IngredientSchema).min(1).max(40),
  prepMinutes: z.number().int().min(0).max(1440),
  cookMinutes: z.number().int().min(0).max(1440),
  steps: z.array(z.string().min(1).max(500)).min(1).max(30),
  notes: z.array(z.string().max(300)).max(10),
});

export type Recipe = z.infer<typeof RecipeSchema>;
