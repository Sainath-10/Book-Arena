import { Router } from 'express';
import { uploadImage } from '../controllers/upload.controller.js';
import { allowRoles, protect } from '../middleware/auth.js';
import { uploadSingleImage } from '../middleware/upload.js';

const router = Router();

router.post(
  '/image',
  protect,
  allowRoles('host', 'admin'),
  uploadSingleImage,
  uploadImage
);

export default router;
