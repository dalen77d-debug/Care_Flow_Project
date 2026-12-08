const AppError = require('../utils/AppError');

// Central permission matrix, documented in one place so it is easy to audit.
const PERMISSIONS = {
  admin: ['*'],
  receptionist: ['patient:read', 'patient:create', 'appointment:create', 'appointment:read', 'appointment:checkin',
                 'appointment:cancel', 'queue:manage', 'schedule:read'],
  doctor: ['appointment:read:own', 'appointment:progress:own', 'queue:serve:own', 'schedule:manage:own', 'patient:read:assigned'],
  patient: ['profile:own', 'appointment:create:own', 'appointment:read:own', 'appointment:cancel:own', 'queue:read:own'],
};

const can = (role, permission) => {
  const list = PERMISSIONS[role] || [];
  return list.includes('*') || list.includes(permission);
};

const requirePermission = (permission) => (req, _res, next) =>
  can(req.user?.role, permission) ? next() : next(new AppError('You do not have permission to perform this action', 403));

// Passes when the requester is staff-with-permission OR owns the resource.
// getOwnerUserId: async (req) => userId string of the resource owner
const allowOwnerOr = (permission, getOwnerUserId) => async (req, _res, next) => {
  try {
    if (can(req.user.role, permission)) return next();
    const ownerId = await getOwnerUserId(req);
    if (ownerId && String(ownerId) === String(req.user._id)) return next();
    next(new AppError('You do not have access to this resource', 403));
  } catch (e) { next(e); }
};

module.exports = { PERMISSIONS, can, requirePermission, allowOwnerOr };
