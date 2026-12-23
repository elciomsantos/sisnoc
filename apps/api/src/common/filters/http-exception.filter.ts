import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";
import type { ApiErrorBody } from "@noc/contracts";

const CODE_BY_STATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: "VALIDATION_FAILED",
  [HttpStatus.UNAUTHORIZED]: "UNAUTHENTICATED",
  [HttpStatus.FORBIDDEN]: "FORBIDDEN",
  [HttpStatus.NOT_FOUND]: "NOT_FOUND",
  [HttpStatus.CONFLICT]: "CONFLICT",
  [HttpStatus.TOO_MANY_REQUESTS]: "RATE_LIMITED",
  [HttpStatus.SERVICE_UNAVAILABLE]: "INTEGRATION_ERROR",
};

/** Padroniza erros no formato da SPEC-03 §3.9, sem vazar stack/segredos. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const isObjectBody = typeof body === "object" && body !== null && "code" in body;

      const message = isObjectBody
        ? String((body as { message?: unknown }).message ?? exception.message)
        : exception.message;
      const details =
        isObjectBody && "details" in body
          ? ((body as { details?: Record<string, unknown> }).details ?? {})
          : Array.isArray((body as { message?: unknown })?.message)
            ? { validation: (body as { message: unknown }).message }
            : typeof body === "object" && body !== null && "message" in body && Array.isArray((body as { message: unknown }).message)
              ? { validation: (body as { message: unknown }).message }
              : {};

      const errorBody: ApiErrorBody = {
        error: {
          code:
            isObjectBody && "code" in body
              ? String((body as { code: unknown }).code)
              : (CODE_BY_STATUS[status] ?? "INTERNAL"),
          message,
          details,
        },
      };
      response.status(status).json(errorBody);
      return;
    }

    const errorBody: ApiErrorBody = {
      error: {
        code: "INTERNAL",
        message: "Erro interno do servidor.",
        details: {},
      },
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(errorBody);
  }
}
