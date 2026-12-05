import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ success: false, error: err.message });
    return;
  }

  // Errors from the request body parser (bad JSON, body too large) carry a
  // `type` and a 4xx status. They are the client's fault, not a server error.
  const { status, type } = err as Error & { status?: number; type?: string };
  if (typeof type === 'string' && status && status >= 400 && status < 500) {
    const error = status === 413 ? 'Request body is too large' : 'Invalid request body';
    res.status(status).json({ success: false, error });
    return;
  }

  console.error('[Server Error]', err);
  const isDev = process.env.NODE_ENV === 'development';
  res.status(500).json({
    success: false,
    error: isDev ? String((err as Error).message ?? 'Internal server error') : 'Internal server error',
  });
}
