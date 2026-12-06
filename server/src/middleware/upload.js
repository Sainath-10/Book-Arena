import multer from 'multer';
import AppError from '../utils/AppError.js';

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new AppError(
          'Only JPEG, PNG or WebP images are allowed',
          400,
          'UNSUPPORTED_TYPE'
        )
      );
    }
    return callback(null, true);
  },
});

export const uploadSingleImage = upload.single('image');
