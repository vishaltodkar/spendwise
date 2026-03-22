export const notFoundHandler = (req, _res, next) => {
  const error = new Error(`Route ${req.originalUrl} not found`);
  error.statusCode = 404;
  next(error);
};

export const errorHandler = (err, req, res, _next) => {
  const statusCode = err.status || err.statusCode || 500;
  const payload = {
    message: err.message || "Internal server error"
  };

  if (err.details) {
    payload.details = err.details;
  }

  if (process.env.NODE_ENV !== "production" && err.stack) {
    payload.stack = err.stack;
    payload.path = req.originalUrl;
  }

  res.status(statusCode).json(payload);

  if (process.env.NODE_ENV !== "production") {
    console.error(`[API Error] ${req.method} ${req.originalUrl}`, err);
  }
};

