import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import { env, hasCloudinary } from '../config/env.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'bookarena-uploads')
  : path.resolve(currentDir, '../../uploads');

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
  });
}

export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please choose an image to upload', 400, 'VALIDATION_ERROR');
  }

  if (hasCloudinary) {
    try {
      const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(dataUri, {
        folder: 'bookarena/facilities',
        resource_type: 'image',
      });

      return res.json({
        data: {
          url: result.secure_url,
          publicId: result.public_id,
        },
      });
    } catch (error) {
      console.error('[upload] Cloudinary upload failed', error);
      throw new AppError('Image upload failed. Please try again.', 502, 'UPLOAD_FAILED');
    }
  }

  // Local development fallback when Cloudinary is not configured.
  await fs.mkdir(uploadsDir, { recursive: true });

  const extension =
    req.file.mimetype === 'image/png'
      ? '.png'
      : req.file.mimetype === 'image/webp'
        ? '.webp'
        : '.jpg';

  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
  await fs.writeFile(path.join(uploadsDir, filename), req.file.buffer);

  const baseUrl = `${req.protocol}://${req.get('host')}`;

  return res.json({
    data: {
      url: `${baseUrl}/uploads/${filename}`,
      publicId: filename,
      local: true,
    },
  });
});
