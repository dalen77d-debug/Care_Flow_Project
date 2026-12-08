const AppError = require('../utils/AppError');

const configuredOrigins = () => (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const isAllowedOrigin = (origin, origins = configuredOrigins()) =>
  !origin || origins.includes(origin);

// Cookie-authenticated state changes must originate from an explicitly trusted browser origin.
// Bearer-token API clients are not subject to this cookie CSRF check.
const protectCookieMutations = (req, _res, next) => {
  const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!unsafeMethod || !req.cookies?.token) return next();

  const origin = req.get('origin');
  if (!origin || !isAllowedOrigin(origin)) {
    return next(new AppError('Request origin is not allowed', 403));
  }
  return next();
};

module.exports = { configuredOrigins, isAllowedOrigin, protectCookieMutations };
