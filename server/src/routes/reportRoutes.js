const router = require('express').Router();
const ctrl = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

// Administrators only. Filters: from, to, doctorId, departmentId, status, groupBy=day|week|month. Add format=csv to download.
router.use(protect, authorize('admin'));
router.get('/appointments', ctrl.appointments);     // daily / weekly / monthly appointment report
router.get('/patients', ctrl.patients);             // patient registrations
router.get('/doctors', ctrl.doctors);               // appointment statistics per doctor
router.get('/departments', ctrl.departments);       // department performance
router.get('/cancellations', ctrl.cancellations);   // cancellation statistics
router.get('/queues', ctrl.queues);                 // queue waiting statistics

module.exports = router;
