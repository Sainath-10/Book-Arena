import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { escapeRegex } from '../utils/validation.js';
import { roleQuery } from '../utils/constants.js';
import { parsePagination } from '../utils/pagination.js';

export const listUsers = asyncHandler(async (req, res) => {
  const { search, role, isActive } = req.query;
  const query = {};

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ name: regex }, { email: regex }];
  }

  if (role) query.role = roleQuery(role);
  if (isActive !== undefined && isActive !== '') query.isActive = isActive === 'true';

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query);

  const [users, total] = await Promise.all([
    User.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNumber),
    User.countDocuments(query),
  ]);

  res.json({
    data: users,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

export const setUserStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body || {};

  if (typeof isActive !== 'boolean') {
    throw new AppError('isActive must be true or false', 400, 'VALIDATION_ERROR');
  }

  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  if (user.role === 'admin') {
    throw new AppError('Admin accounts cannot be blocked from this screen', 403, 'FORBIDDEN');
  }

  user.isActive = isActive;
  await user.save();

  res.json({ data: { user } });
});
