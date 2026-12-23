import { z } from "zod";

// the codes every error body can carry
export const ErrorCodeSchema = z.enum([
  "NOT_FOOD",
  "FILE_TOO_LARGE",
  "RATE_LIMITED",
  "AI_UNAVAILABLE",
  "TIMEOUT",
  "BAD_OUTPUT",
  "INVALID_REQUEST",
  "UNSUPPORTED_FILE_TYPE",
  "INTERNAL",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

// the JSON body of every error response
export const ErrorBodySchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string().min(1),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
