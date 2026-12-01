import { NextFunction, Request, Response } from 'express';
import { AppError } from './index.js';

export const errorMiddleware = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (err instanceof AppError) {
    console.error(`Error ${req.method} ${req.url} - ${err.message}`);

    return res.status(err.status).json({
      status: 'error',
      message: err.message,
      ...(err.details !== undefined && {
        details: err.details,
      }),
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      status: 'error',
      message: 'Unauthorized: Token expired',
    });
  }

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      status: 'error',
      message: 'Unauthorized: Invalid token',
    });
  }

  const errWithStatus = err as Error & { status?: number; type?: string };
  if (
    errWithStatus.type === 'entity.too.large' ||
    err.name === 'PayloadTooLargeError' ||
    errWithStatus.status === 413
  ) {
    return res.status(413).json({
      status: 'error',
      message: 'Uploaded payload is too large. Please choose a smaller image.',
    });
  }

  if (errWithStatus.type === 'entity.parse.failed') {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid JSON request payload.',
    });
  }

  console.error('Unhandled error:', err);

  return res.status(500).json({
    status: 'error',
    message: 'Something went wrong, please try again!',
  });
};
