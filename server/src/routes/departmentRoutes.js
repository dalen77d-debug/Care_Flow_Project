const router = require('express').Router();
const ctrl = require('../controllers/departmentController');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createDepartmentSchema, updateDepartmentSchema } = require('../validators/departmentValidators');

router.post('/bulk-delete', protect, authorize('admin'), require('../controllers/bulkDeleteController').departments);
router.get('/', optionalAuth, ctrl.list);
router.get('/:id', optionalAuth, ctrl.get);
router.post('/', protect, authorize('admin'), validate(createDepartmentSchema), ctrl.create);
router.put('/:id', protect, authorize('admin'), validate(updateDepartmentSchema), ctrl.update);
router.delete('/:id', protect, authorize('admin'), ctrl.remove);

module.exports = router;
