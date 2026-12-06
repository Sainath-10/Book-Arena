import multer from 'multer';
import AppError from '../utils/AppError.js';

function duplicateKeyError(error) {
  const pattern = error.keyPattern || {};

  if (pattern.email) {
    return new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }
  if (pattern.occupancyKeys) {
    return new AppError(
      'That slot is no longer available. Please choose another time.',
      409,
      'SLOT_UNAVAILABLE'
    );
  }
  if (pattern.slug) {
    return new AppError('A facility with this name already exists', 409, 'SLUG_EXISTS');
  }
  if (pattern.facility && pattern.name) {
    return new AppError(
      'A court with this name already exists in the facility',
      409,
      'COURT_NAME_EXISTS'
    );
  }
  if (pattern.bookingCode) {
    return new AppError('Could not generate a unique booking code', 409, 'BOOKING_CODE_CONFLICT');
  }
  if (pattern.booking) {
    return new AppError('This booking has already been reviewed', 409, 'REVIEW_EXISTS');
  }
  return new AppError('A duplicate record already exists', 409, 'DUPLICATE_KEY');
}

export default function errorHandler(error, req, res, next) {
  let err = error;

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      err = new AppError('Image must be 5 MB or smaller', 413, 'PAYLOAD_TOO_LARGE');
    } else {
      err = new AppError(err.message, 400, 'UPLOAD_ERROR');
    }
  }

  if (err.name === 'ValidationError') {
    const errors = Object.fromEntries(
      Object.entries(err.errors).map(([field, detail]) => [field, detail.message])
    );
    err = new AppError('Please check the highlighted fields', 400, 'VALIDATION_ERROR', errors);
  }

  if (err.name === 'CastError') {
    err = new AppError('Invalid identifier', 400, 'INVALID_ID');
  }

  if (err.code === 11000) {
    err = duplicateKeyError(err);
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    err = new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  if (err.type === 'entity.parse.failed') {
    err = new AppError('Request body must be valid JSON', 400, 'VALIDATION_ERROR');
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message =
    statusCode >= 500 ? 'Something went wrong on our side. Please try again.' : err.message;

  if (statusCode >= 500) {
    console.error('[error]', err);
  }

  res.status(statusCode).json({
    message,
    code,
    ...(err.errors ? { errors: err.errors } : {}),
    ...(err.details ? { details: err.details } : {}),
  });
}
