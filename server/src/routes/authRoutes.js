const router = require('express').Router();
const ctrl = require('../controllers/authController');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { registerSchema, loginSchema } = require('../validators/authValidators');
const { changePasswordSchema, selfUpdateAccountSchema } = require('../validators/userValidators');
const profileImageUpload = require('../middleware/profileImageUpload');
const profileImageController = require('../controllers/profileImageController');

router.post('/register', authLimiter, validate(registerSchema), ctrl.register);
router.post('/login', authLimiter, validate(loginSchema), ctrl.login);
router.post('/logout', ctrl.logout);
router.get('/me', protect, ctrl.me);
router.patch('/profile', protect, authorize('admin', 'receptionist'), validate(selfUpdateAccountSchema), ctrl.updateAccountProfile);
router.post('/profile-image', protect, profileImageUpload, profileImageController.upload);
router.delete('/profile-image', protect, profileImageController.remove);
router.patch('/password', protect, validate(changePasswordSchema), ctrl.changePassword);

module.exports = router;
