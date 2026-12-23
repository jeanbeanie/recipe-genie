import type { ErrorCode } from "../schemas/error.schema";

// the single source of HTTP statuses for error codes (design.md section 8)
export const HTTP_STATUS: Record<ErrorCode, number> = {
  NOT_FOOD: 422,
  FILE_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503,
  TIMEOUT: 504,
  BAD_OUTPUT: 502,
  INVALID_REQUEST: 400,
  UNSUPPORTED_FILE_TYPE: 415,
  INTERNAL: 500,
};

// an expected failure with a user-safe message, sent by errorHandler
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}
