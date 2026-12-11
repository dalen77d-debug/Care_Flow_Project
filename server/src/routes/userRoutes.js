const router = require('express').Router();
const ctrl = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createStaffSchema, createReceptionistSchema, updateUserSchema, resetPasswordSchema } = require('../validators/userValidators');

router.use(protect, authorize('admin'));
router.post('/receptionists/bulk-delete', require('../controllers/bulkDeleteController').receptionists);
router.post('/receptionists', validate(createReceptionistSchema), ctrl.createReceptionist);
router.delete('/receptionists/:id', ctrl.deactivateReceptionist);
router.delete('/patients/:id', ctrl.deletePatient);
router.route('/').get(ctrl.list).post(validate(createStaffSchema), ctrl.createStaff);
router.route('/:id').get(ctrl.get).patch(validate(updateUserSchema), ctrl.update).delete(ctrl.deactivate);
router.post('/:id/reset-password', validate(resetPasswordSchema), ctrl.resetPassword);

module.exports = router;
