import { z } from "zod";

// lighter = diet-conscious, classic = the dish as normally made, indulgent = richer
export const StyleSchema = z.enum(
  ["lighter", "classic", "indulgent"],
  "style must be one of lighter, classic or indulgent.",
);

export type Style = z.infer<typeof StyleSchema>;

const SERVINGS_MESSAGE = "servings must be a whole number from 1 to 50.";

// the text fields of POST /api/recipe; each issue message is shown to the user as is
export const RecipeRequestSchema = z.object({
  style: StyleSchema,
  servings: z.coerce
    .number(SERVINGS_MESSAGE)
    .int(SERVINGS_MESSAGE)
    .min(1, SERVINGS_MESSAGE)
    .max(50, SERVINGS_MESSAGE),
});
