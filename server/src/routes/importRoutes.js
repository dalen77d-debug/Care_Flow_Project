const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/importController');
const { protect, authorize } = require('../middleware/auth');
const AppError = require('../utils/AppError');

const csvTypes = new Set(['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain', 'application/octet-stream']);
const xlsxTypes = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
]);
const uploadFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, fieldSize: 1024 * 1024, parts: 3 },
  fileFilter: (_req, file, callback) => {
    const extension = file.originalname.toLowerCase().split('.').pop();
    const valid = extension === 'csv' ? csvTypes.has(file.mimetype)
      : extension === 'xlsx' ? xlsxTypes.has(file.mimetype)
        : false;
    callback(valid ? null : new AppError('Only CSV and XLSX files are supported', 400), valid);
  },
}).single('file');

const receiveFile = (req, res, next) => {
  uploadFile(req, res, (error) => {
    if (!error) return next();
    if (error instanceof AppError) return next(error);
    if (error.code === 'LIMIT_FILE_SIZE') return next(new AppError('File exceeds the 5 MB upload limit', 413));
    if (error.code === 'LIMIT_UNEXPECTED_FILE') return next(new AppError('Upload exactly one file using the file field', 400));
    return next(new AppError(`File upload failed: ${error.message}`, 400));
  });
};

router.use(protect, authorize('admin'));
router.post('/:type/preview', receiveFile, ctrl.preview);
router.post('/:type/confirm', receiveFile, ctrl.confirm);

module.exports = router;
