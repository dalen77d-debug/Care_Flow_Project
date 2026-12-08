const AppError = require('../utils/AppError');

const notFound = (req, _res, next) => next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  let e = err;
  if (err.name === 'ValidationError' && err.errors) {
    e = new AppError('Validation failed', 400, Object.values(err.errors).map((x) => x.message));
  } else if (err.name === 'CastError') {
    e = new AppError(`Invalid ${err.path}`, 400);
  } else if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    e = new AppError(`Duplicate value for ${field}`, 409);
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    e = new AppError('Invalid or expired token', 401);
  }
  const status = e.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : e.message,
    ...(e.details ? { details: e.details } : {}),
  });
};

module.exports = { notFound, errorHandler };
