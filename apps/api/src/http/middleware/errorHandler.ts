import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../errors.js';

export const errorHandler = (): ErrorRequestHandler => (err, req, res, _next) => {
  void _next;
  const requestId = req.requestId;

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        details: err.issues,
        requestId
      }
    });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details, requestId }
    });
  }

  return res.status(500).json({
    error: { code: 'INTERNAL', message: 'Internal server error', requestId }
  });
};
