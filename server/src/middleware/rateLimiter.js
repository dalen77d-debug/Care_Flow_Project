const rateLimit = require('express-rate-limit');

const make = (windowMs, max, message) =>
  rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, message: { success: false, message } });

module.exports = {
  authLimiter: make(15 * 60 * 1000, 20, 'Too many attempts. Please try again in 15 minutes.'),
  apiLimiter: make(60 * 1000, 300, 'Too many requests. Please slow down.'),
};
