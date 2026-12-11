const jwt = require('jsonwebtoken');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Accepts HTTP-only cookie or "Authorization: Bearer <token>".
const protect = asyncHandler(async (req, _res, next) => {
  let token = req.cookies?.token;
  const header = req.headers.authorization;
  if (!token && header?.startsWith('Bearer ')) token = header.split(' ')[1];
  if (!token) throw new AppError('Authentication required', 401);

  const payload = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.deletedAt) throw new AppError('Account not found or deactivated', 401);
  req.user = user;
  next();
});

// Role-based access control: authorize('admin', 'receptionist')
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new AppError('Authentication required', 401));
  if (!roles.includes(req.user.role)) return next(new AppError('You do not have permission to perform this action', 403));
  next();
};

// Attaches req.user when a valid token is present; anonymous requests continue.
const optionalAuth = async (req, _res, next) => {
  try {
    let token = req.cookies?.token;
    const header = req.headers.authorization;
    if (!token && header?.startsWith('Bearer ')) token = header.split(' ')[1];
    if (token) {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub);
      if (user && user.isActive && !user.deletedAt) req.user = user;
    }
  } catch (_) { /* treat as anonymous */ }
  next();
};

module.exports = { protect, authorize, optionalAuth };
