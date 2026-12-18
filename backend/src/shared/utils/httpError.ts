// An error with an HTTP status. Throw these from services and controllers instead of a plain Error, so the client gets a
// 400 / 404 / 409 rather than a 500. `errorHandler` turns them into the `{ success: false, error }` response.
export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }

  static badRequest(message: string) {
    return new HttpError(400, message);
  }

  static notFound(message: string) {
    return new HttpError(404, message);
  }

  static conflict(message: string) {
    return new HttpError(409, message);
  }
}
