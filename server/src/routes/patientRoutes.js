const router = require('express').Router();
const ctrl = require('../controllers/patientController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createPatientSchema } = require('../validators/patientValidators');

router.use(protect);
router.get('/me', authorize('patient'), ctrl.getMe);                       // must precede /:id
router.get('/', authorize('admin', 'receptionist'), ctrl.list);
router.post('/', authorize('admin', 'receptionist'), validate(createPatientSchema), ctrl.create);
router.get('/:id', authorize('admin', 'receptionist', 'patient', 'doctor'), ctrl.get);   // ownership enforced in controller
router.put('/:id', authorize('admin', 'receptionist', 'patient'), ctrl.update);          // field rules per role in controller
router.delete('/:id', authorize('admin'), ctrl.remove);

module.exports = router;
