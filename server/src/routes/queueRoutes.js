const router = require('express').Router();
const ctrl = require('../controllers/queueController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { checkInSchema, nextSchema, queueStatusSchema } = require('../validators/queueValidators');

router.use(protect);
router.get('/summary', authorize('admin', 'receptionist', 'doctor'), ctrl.summary);   // before /:id
router.get('/my', authorize('patient'), ctrl.my);
router.get('/', ctrl.list);                                                            // scoped by role
router.post('/check-in', authorize('admin', 'receptionist'), validate(checkInSchema), ctrl.checkIn);
router.post('/next', authorize('admin', 'receptionist', 'doctor'), validate(nextSchema), ctrl.next);
router.get('/:id', ctrl.get);
router.patch('/:id/status', authorize('admin', 'receptionist', 'doctor'), validate(queueStatusSchema), ctrl.updateStatus);

module.exports = router;
