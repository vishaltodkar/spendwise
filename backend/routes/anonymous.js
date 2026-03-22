import express from 'express';
import {
  generateAnonymousId,
  saveAnonymousOrders,
  getAnonymousOrders,
  getAnonymousDashboard,
  getAnonymousAnalytics
} from '../controllers/anonymousController.js';

const router = express.Router();

// @desc    Generate anonymous user ID
// @route   POST /api/anonymous/generate-id
// @access  Public
router.post('/generate-id', generateAnonymousId);

// @desc    Save scraped orders for anonymous user
// @route   POST /api/anonymous/:userId/orders
// @access  Public
router.post('/:userId/orders', saveAnonymousOrders);

// @desc    Get anonymous user's orders
// @route   GET /api/anonymous/:userId/orders
// @access  Public
router.get('/:userId/orders', getAnonymousOrders);

// @desc    Get anonymous user's dashboard data
// @route   GET /api/anonymous/:userId/dashboard
// @access  Public
router.get('/:userId/dashboard', getAnonymousDashboard);

// @desc    Get analytics for anonymous user
// @route   GET /api/anonymous/:userId/analytics
// @access  Public
router.get('/:userId/analytics', getAnonymousAnalytics);

export default router;