import type { FastifyReply } from "fastify";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@flowcheck/shared";

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function sendError(reply: FastifyReply, error: unknown): void {
  if (error instanceof ZodError) {
    const body: ApiErrorBody = {
      error: { code: "VALIDATION_ERROR", message: "Invalid input", details: error.issues },
    };
    void reply.status(400).send(body);
    return;
  }
  if (error instanceof HttpError) {
    const body: ApiErrorBody = {
      error: { code: error.code, message: error.message, details: error.details },
    };
    void reply.status(error.statusCode).send(body);
    return;
  }
  reply.log.error(error);
  const body: ApiErrorBody = {
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  };
  void reply.status(500).send(body);
}

export const unauthorized = () => new HttpError(401, "UNAUTHORIZED", "Authentication required");
export const forbidden = (msg = "Forbidden") => new HttpError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Not found") => new HttpError(404, "NOT_FOUND", msg);
export const badRequest = (msg: string, details?: unknown) => new HttpError(400, "BAD_REQUEST", msg, details);
export const conflict = (msg: string) => new HttpError(409, "CONFLICT", msg);
