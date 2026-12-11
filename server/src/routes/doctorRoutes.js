const router = require('express').Router();
const ctrl = require('../controllers/doctorController');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createDoctorSchema } = require('../validators/doctorValidators');

router.post('/bulk-delete', protect, authorize('admin'), require('../controllers/bulkDeleteController').doctors);
router.get('/', optionalAuth, ctrl.list);
router.get('/:id', optionalAuth, ctrl.get);
router.post('/', protect, authorize('admin'), validate(createDoctorSchema), ctrl.create);
router.put('/:id', protect, authorize('admin', 'doctor'), ctrl.update); // field rules enforced per role in controller
router.delete('/:id', protect, authorize('admin'), ctrl.remove);

module.exports = router;
