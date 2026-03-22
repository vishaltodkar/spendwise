import express from 'express';
import {
  getSpendingTrends,
  getPlatformSpending,
  getTopRestaurants,
  getOrderPatterns,
  getDashboardData,
  getCuisineAnalysis
} from '../controllers/analyticsController.js';

import {
  validateAnalyticsQuery
} from '../middleware/validation.js';

import { protect, restrictTo } from '../middleware/auth.js';

const router = express.Router();

// Apply authentication to all routes
router.use(protect);

// @desc    Get comprehensive dashboard data
// @route   GET /api/analytics/dashboard
// @access  Private
router.get('/dashboard', 
  validateAnalyticsQuery,
  getDashboardData
);

// @desc    Get spending trends
// @route   GET /api/analytics/spending-trends
// @access  Private
router.get('/spending-trends', 
  validateAnalyticsQuery,
  getSpendingTrends
);

// @desc    Get platform spending analysis
// @route   GET /api/analytics/platform-spending
// @access  Private
router.get('/platform-spending', 
  validateAnalyticsQuery,
  getPlatformSpending
);

// @desc    Get top restaurants
// @route   GET /api/analytics/top-restaurants
// @access  Private
router.get('/top-restaurants', 
  validateAnalyticsQuery,
  getTopRestaurants
);

// @desc    Get order patterns (time analysis)
// @route   GET /api/analytics/order-patterns
// @access  Private
router.get('/order-patterns', 
  restrictTo('premium', 'enterprise'), // Premium feature
  getOrderPatterns
);

// @desc    Get cuisine analysis
// @route   GET /api/analytics/cuisine-analysis
// @access  Private
router.get('/cuisine-analysis', 
  validateAnalyticsQuery,
  getCuisineAnalysis
);

export default router;