const router = require('express').Router();
const ctrl = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');

router.use(protect);                                  // every role; always scoped to the caller
router.get('/', ctrl.list);                           // ?unread=true&type=&page=&limit=
router.get('/unread-count', ctrl.unreadCount);
router.patch('/read-all', ctrl.markAllRead);          // before /:id
router.patch('/:id/read', ctrl.markRead);

module.exports = router;
