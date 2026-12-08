const { ActivityLog } = require('../models');

// Never lets logging failures break the main request.
async function logActivity({ userId, action, entity, entityId, description, ip }, session) {
  try {
    await ActivityLog.create([{ userId, action, entity, entityId: entityId && String(entityId), description, ip }], { session });
  } catch (err) {
    console.error('Activity log failed:', err.message);
  }
}
module.exports = { logActivity };
