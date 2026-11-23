// JSON 404 for unknown API routes
export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Global error handler. Maps known error types to client errors and never
// returns stack traces or internal messages for unexpected (500) errors.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return;

  // Malformed JSON body (express.json)
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  // Body larger than express.json limit
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  // Mongoose: value could not be cast (e.g. invalid ObjectId)
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: `Invalid value for ${err.path}` });
  }
  // Mongoose: schema validation failed
  if (err?.name === 'ValidationError') {
    const fields = Object.fromEntries(
      Object.entries(err.errors || {}).map(([key, e]) => [key, e?.message || 'Invalid value'])
    );
    return res.status(400).json({ error: 'Validation failed', fields });
  }
  // MongoDB duplicate key (unique index)
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'field';
    return res.status(409).json({ error: `Duplicate value for ${field}` });
  }

  // Deliberate service errors carry a safe message and a machine code, even
  // for 5xx (e.g. 503 when the code runner is down)
  if (err?.name === 'EngineError' && Number.isInteger(err.status)) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }

  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    return res.status(status).json({ error: 'Internal server error' });
  }
  return res.status(status).json({ error: err.message || 'Request failed' });
}
