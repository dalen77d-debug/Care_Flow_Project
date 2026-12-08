const AppError = require('../utils/AppError');

// validate(zodSchema, 'body' | 'query' | 'params')
module.exports = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    return next(new AppError('Validation failed', 400, details));
  }
  req[source] = result.data;
  next();
};
