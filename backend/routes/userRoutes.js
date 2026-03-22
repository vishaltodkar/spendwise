import express from 'express';
import {
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  getUserStats,
  updateUserSubscription,
  getUserOrderSummary
} from '../controllers/userController.js';

import {
  validateResourceId,
  handleValidationErrors
} from '../middleware/validation.js';

import { protect, restrictTo } from '../middleware/auth.js';

const router = express.Router();

// Apply authentication to all routes
router.use(protect);

// @desc    Get user statistics
// @route   GET /api/users/stats
// @access  Private
router.get('/stats', getUserStats);

// @desc    Get all users (admin/premium only)
// @route   GET /api/users
// @access  Private/Admin
router.get('/', 
  restrictTo('premium', 'enterprise'),
  getUsers
);

// @desc    Get single user by ID
// @route   GET /api/users/:id
// @access  Private
router.get('/:id', 
  validateResourceId,
  getUser
);

// @desc    Update user (admin only)
// @route   PUT /api/users/:id
// @access  Private/Admin
router.put('/:id', 
  restrictTo('premium', 'enterprise'),
  validateResourceId,
  updateUser
);

// @desc    Delete user (admin only)
// @route   DELETE /api/users/:id
// @access  Private/Admin
router.delete('/:id', 
  restrictTo('enterprise'), // Only enterprise can delete users
  validateResourceId,
  deleteUser
);

// @desc    Update user subscription (admin only)
// @route   PUT /api/users/:id/subscription
// @access  Private/Admin
router.put('/:id/subscription', 
  restrictTo('enterprise'),
  validateResourceId,
  updateUserSubscription
);

// @desc    Get user's order summary
// @route   GET /api/users/:id/orders-summary
// @access  Private
router.get('/:id/orders-summary', 
  validateResourceId,
  getUserOrderSummary
);

export default router;