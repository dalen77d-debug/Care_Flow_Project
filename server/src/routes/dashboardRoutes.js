const router = require('express').Router();
const ctrl = require('../controllers/dashboardController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/', ctrl.me);                                              // dashboard for the caller's own role
router.get('/admin', authorize('admin'), ctrl.admin);                  // ?days=7..90 (default 30) for charts
router.get('/doctor', authorize('doctor'), ctrl.doctor);
router.get('/receptionist', authorize('receptionist'), ctrl.receptionist);
router.get('/patient', authorize('patient'), ctrl.patient);

module.exports = router;
