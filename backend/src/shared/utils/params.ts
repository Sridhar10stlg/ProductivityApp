import { HttpError } from './httpError';

// A numeric id from the URL. `parseInt('abc')` is NaN, which Prisma rejects with a 500; a bad id is a 400.
export function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw HttpError.badRequest('Invalid id');
  return id;
}
