const router = require('express').Router();
const ctrl = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { settingsSchema } = require('../validators/userValidators');

router.use(protect);
router.get('/settings', authorize('admin', 'receptionist'), ctrl.getSettings);
router.put('/settings', authorize('admin'), validate(settingsSchema), ctrl.updateSettings);
router.get('/activity-logs', authorize('admin'), ctrl.activityLogs);

module.exports = router;
