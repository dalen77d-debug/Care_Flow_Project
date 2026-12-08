const router = require('express').Router();
const ctrl = require('../controllers/scheduleController');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createScheduleSchema, updateScheduleSchema } = require('../validators/scheduleValidators');

router.get('/:doctorId/slots', optionalAuth, ctrl.slots);
router.get('/:doctorId/availability', optionalAuth, ctrl.availability);
router.get('/:doctorId', optionalAuth, ctrl.get);
router.post('/', protect, authorize('admin'), validate(createScheduleSchema), ctrl.create);
router.put('/:id', protect, authorize('admin', 'doctor'), validate(updateScheduleSchema), ctrl.update);
router.delete('/:id', protect, authorize('admin'), ctrl.remove);

module.exports = router;
