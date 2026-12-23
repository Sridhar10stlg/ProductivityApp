import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError';

// Turns anything thrown in a route into a `{ success: false, error }` response with the right status:
// validation 400, bad input 400, missing 404, duplicate or in use 409, everything else 500.
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ZodError) {
    res.status(400).json({ success: false, error: 'Validation Error', details: err.issues });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ success: false, error: err.message });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // P2025: update, delete or connect on a row that does not exist. P2002: unique constraint. P2003: foreign key.
    if (err.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Not found' });
      return;
    }
    if (err.code === 'P2002') {
      res.status(409).json({ success: false, error: 'An item with that name already exists' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({ success: false, error: 'It refers to an item that does not exist' });
      return;
    }
  }

  // Malformed JSON body (body-parser) and upload problems (multer: too large, unexpected field)
  const status = (err as { status?: number }).status;
  if (err instanceof SyntaxError && status === 400) {
    res.status(400).json({ success: false, error: 'The request body is not valid JSON' });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(400).json({ success: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'The file is larger than 10 MB' : err.message });
    return;
  }

  console.error(err.stack);
  res.status(500).json({ success: false, error: err.message || 'Internal Server Error' });
}
