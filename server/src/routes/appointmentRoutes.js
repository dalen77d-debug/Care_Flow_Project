const router = require('express').Router();
const ctrl = require('../controllers/appointmentController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createAppointmentSchema, updateAppointmentSchema, statusSchema } = require('../validators/appointmentValidators');

router.use(protect);
router.post('/', authorize('patient', 'receptionist', 'admin'), validate(createAppointmentSchema), ctrl.create);
router.get('/', ctrl.list); // scoped by role in the controller
router.get('/:id', ctrl.get);
router.put('/:id', authorize('patient', 'receptionist', 'admin'), validate(updateAppointmentSchema), ctrl.update);
router.patch('/:id/status', validate(statusSchema), ctrl.updateStatus); // transition rules per role in the service
router.delete('/:id', authorize('admin'), ctrl.remove);

module.exports = router;
