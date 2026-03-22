import { Router } from 'express';
const router = Router();

// Import controllers and middleware
import {
  getOrders,
  getOrder,
  createOrder,
  updateOrder,
  deleteOrder,
  getOrdersSummary,
  bulkImportOrders
} from '../controllers/orderController.js';

import { validateCreateOrder, validateUpdateOrder, validateBulkImport, validateOrdersQuery, validateResourceId, validateDateRange, validateOrderTotals } from '../middleware/validation.js';

import { protect, restrictTo, userRateLimit } from '../middleware/auth.js';

// Apply authentication to all routes
router.use(protect);

// @desc    Get orders summary
// @route   GET /api/orders/summary
// @access  Private
router.get('/summary', getOrdersSummary);

// @desc    Bulk import orders
// @route   POST /api/orders/bulk-import
// @access  Private
router.post('/bulk-import', 
  restrictTo('premium', 'enterprise'), // Premium feature
  userRateLimit(10, 60 * 60 * 1000), // 10 bulk imports per hour
  validateBulkImport,
  bulkImportOrders
);

// @desc    Get all orders for authenticated user
// @route   GET /api/orders
// @access  Private
router.get('/', 
  validateOrdersQuery,
  validateDateRange,
  getOrders
);

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
router.post('/', 
  validateCreateOrder,
  validateOrderTotals,
  createOrder
);

// @desc    Get single order by ID
// @route   GET /api/orders/:id
// @access  Private
router.get('/:id', 
  validateResourceId,
  getOrder
);

// @desc    Update order
// @route   PUT /api/orders/:id
// @access  Private
router.put('/:id', 
  validateUpdateOrder,
  validateOrderTotals,
  updateOrder
);

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private
router.delete('/:id', 
  validateResourceId,
  deleteOrder
);

export default router;