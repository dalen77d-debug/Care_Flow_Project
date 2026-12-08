const { Notification } = require('../models');

// Best-effort: a notification failure must never break the business operation.
async function notify(userId, { title, message, type = 'system', link }) {
  if (!userId) return;
  try { await Notification.create({ userId, title, message, type, link }); }
  catch (e) { console.error('Notification failed:', e.message); }
}

const notifyMany = (userIds, payload) => Promise.all([...new Set(userIds.map(String))].map((id) => notify(id, payload)));

module.exports = { notify, notifyMany };
