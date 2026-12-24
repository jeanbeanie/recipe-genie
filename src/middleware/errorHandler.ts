import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { AppError, HTTP_STATUS } from "../errors/appError";
import type { ErrorBody } from "../schemas/error.schema";
import { MAX_IMAGE_BYTES } from "../config";

const INTERNAL_MESSAGE = "Something went wrong.";

function fromMulterError(err: multer.MulterError): AppError {
  if (err.code === "LIMIT_FILE_SIZE") {
    return new AppError(
      "FILE_TOO_LARGE",
      `Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024}MB).`,
    );
  }
  return new AppError("INVALID_REQUEST", "Invalid upload.");
}

// client errors from Express internals (static files, body parsers) keep Express's own response
function hasClientErrorStatus(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  const code = typeof status === "number" ? status : statusCode;
  return typeof code === "number" && code >= 400 && code <= 499;
}

// the only place that writes an error response; unknown errors are logged, never sent
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  let appError: AppError;
  if (err instanceof AppError) {
    appError = err;
  } else if (err instanceof multer.MulterError) {
    appError = fromMulterError(err);
  } else if (hasClientErrorStatus(err)) {
    next(err);
    return;
  } else {
    console.error(err);
    appError = new AppError("INTERNAL", INTERNAL_MESSAGE);
  }

  const body: ErrorBody = { error: { code: appError.code, message: appError.message } };
  res.status(HTTP_STATUS[appError.code]).json(body);
}
