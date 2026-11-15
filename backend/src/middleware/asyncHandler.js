// Express 4 does not catch rejected promises from async route handlers.
// Wrapping a handler forwards any thrown/rejected error to next(), so the
// global error handler responds instead of the Node process crashing.
export function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
