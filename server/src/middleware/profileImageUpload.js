const multer = require('multer');
const AppError = require('../utils/AppError');

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new AppError('Choose a JPG, JPEG, PNG, or WEBP image', 400));
    }
    callback(null, true);
  },
});

module.exports = (req, res, next) => {
  upload.single('profileImage')(req, res, (error) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('Image must be 5 MB or smaller', 400));
    }
    if (error instanceof multer.MulterError) {
      return next(new AppError('Invalid image upload request', 400));
    }
    if (error) return next(error);
    next();
  });
};
