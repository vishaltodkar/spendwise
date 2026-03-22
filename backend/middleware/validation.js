import { body, param, query, validationResult } from 'express-validator';

// Common validation patterns
const emailValidation = body('email')
  .isEmail()
  .normalizeEmail()
  .withMessage('Please provide a valid email address');

const passwordValidation = body('password')
  .isLength({ min: 6 })
  .withMessage('Password must be at least 6 characters long')
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
  .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number');

const nameValidation = (field) => body(field)
  .trim()
  .isLength({ min: 1, max: 50 })
  .withMessage(`${field} must be between 1 and 50 characters`)
  .matches(/^[a-zA-Z\s]+$/)
  .withMessage(`${field} must contain only letters and spaces`);

const mongoIdValidation = (field = 'id') => param(field)
  .isMongoId()
  .withMessage('Invalid ID format');

// Error handler middleware
export const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
        value: error.value
      }))
    });
  }
  next();
};

// Auth validation rules
export const validateRegister = [
  emailValidation,
  passwordValidation,
  nameValidation('firstName'),
  nameValidation('lastName'),
  
  // Optional preferences validation
  body('preferences.currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
    .withMessage('Invalid currency'),
    
  body('preferences.timezone')
    .optional()
    .isString()
    .withMessage('Timezone must be a string'),
    
  body('preferences.defaultPlatforms')
    .optional()
    .isArray()
    .withMessage('Default platforms must be an array'),
    
  body('preferences.defaultPlatforms.*')
    .optional()
    .isIn(['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other'])
    .withMessage('Invalid platform'),

  handleValidationErrors
];

export const validateLogin = [
  emailValidation,
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

export const validateChangePassword = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  passwordValidation,
  handleValidationErrors
];

export const validateUpdateProfile = [
  nameValidation('firstName').optional(),
  nameValidation('lastName').optional(),
  
  body('preferences.currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
    .withMessage('Invalid currency'),
    
  body('preferences.defaultPlatforms')
    .optional()
    .isArray()
    .withMessage('Default platforms must be an array'),

  handleValidationErrors
];

// Order validation rules
export const validateCreateOrder = [
  body('platform')
    .isIn(['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other'])
    .withMessage('Invalid platform'),
    
  body('platformOrderId')
    .trim()
    .notEmpty()
    .withMessage('Platform order ID is required'),
    
  body('orderDate')
    .isISO8601()
    .withMessage('Invalid order date format'),
    
  body('restaurantName')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Restaurant name must be between 1 and 200 characters'),
    
  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item is required'),
    
  body('items.*.name')
    .trim()
    .notEmpty()
    .withMessage('Item name is required'),
    
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Item quantity must be at least 1'),
    
  body('items.*.price')
    .isFloat({ min: 0 })
    .withMessage('Item price must be non-negative'),
    
  body('pricing.itemTotal')
    .isFloat({ min: 0 })
    .withMessage('Item total must be non-negative'),
    
  body('pricing.totalAmount')
    .isFloat({ min: 0 })
    .withMessage('Total amount must be non-negative'),
    
  body('pricing.deliveryFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Delivery fee must be non-negative'),
    
  body('pricing.gst')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('GST must be non-negative'),
    
  body('payment.method')
    .isIn(['credit_card', 'debit_card', 'upi', 'wallet', 'netbanking', 'cash_on_delivery', 'other'])
    .withMessage('Invalid payment method'),
    
  body('delivery.address')
    .trim()
    .notEmpty()
    .withMessage('Delivery address is required'),

  handleValidationErrors
];

export const validateUpdateOrder = [
  mongoIdValidation(),
  
  body('platform')
    .optional()
    .isIn(['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other'])
    .withMessage('Invalid platform'),
    
  body('orderDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid order date format'),
    
  body('restaurantName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Restaurant name must be between 1 and 200 characters'),
    
  body('pricing.itemTotal')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Item total must be non-negative'),
    
  body('pricing.totalAmount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Total amount must be non-negative'),

  handleValidationErrors
];

export const validateBulkImport = [
  body('orders')
    .isArray({ min: 1 })
    .withMessage('Orders array is required and must contain at least one order'),
    
  body('orders.*.platform')
    .isIn(['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other'])
    .withMessage('Invalid platform'),
    
  body('orders.*.platformOrderId')
    .trim()
    .notEmpty()
    .withMessage('Platform order ID is required'),
    
  body('orders.*.restaurantName')
    .trim()
    .notEmpty()
    .withMessage('Restaurant name is required'),
    
  body('orders.*.pricing.totalAmount')
    .isFloat({ min: 0 })
    .withMessage('Total amount must be non-negative'),

  handleValidationErrors
];

// Query parameter validation
export const validateOrdersQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
    
  query('platform')
    .optional()
    .isIn(['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other', 'all'])
    .withMessage('Invalid platform'),
    
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid start date format'),
    
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid end date format'),
    
  query('sortBy')
    .optional()
    .isIn(['orderDate', 'totalAmount', 'restaurantName', 'platform'])
    .withMessage('Invalid sort field'),
    
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),

  handleValidationErrors
];

export const validateAnalyticsQuery = [
  query('period')
    .optional()
    .isIn(['daily', 'weekly', 'monthly', 'yearly', 'all'])
    .withMessage('Invalid period'),
    
  query('year')
    .optional()
    .isInt({ min: 2020, max: new Date().getFullYear() + 1 })
    .withMessage('Invalid year'),
    
  query('months')
    .optional()
    .isInt({ min: 1, max: 36 })
    .withMessage('Months must be between 1 and 36'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be between 1 and 50'),

  handleValidationErrors
];

// Resource ID validation
export const validateResourceId = [
  mongoIdValidation(),
  handleValidationErrors
];

// Custom validation for specific business rules
export const validateDateRange = (req, res, next) => {
  const { startDate, endDate } = req.query;
  
  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (start > end) {
      return res.status(400).json({
        success: false,
        message: 'Start date cannot be after end date'
      });
    }
    
    // Limit date range to 2 years
    const twoYearsMs = 2 * 365 * 24 * 60 * 60 * 1000;
    if (end - start > twoYearsMs) {
      return res.status(400).json({
        success: false,
        message: 'Date range cannot exceed 2 years'
      });
    }
  }
  
  next();
};

export const validateOrderTotals = (req, res, next) => {
  const { pricing } = req.body;
  
  if (pricing) {
    const { itemTotal, deliveryFee = 0, gst = 0, platformFee = 0, serviceCharge = 0, packagingCharges = 0, discount = { amount: 0 }, tip = 0, totalAmount } = pricing;
    
    // Calculate expected total
    const calculatedTotal = itemTotal + deliveryFee + gst + platformFee + serviceCharge + packagingCharges + tip - (discount.amount || 0);
    
    // Allow small rounding differences (±1 rupee)
    const tolerance = 1;
    if (Math.abs(totalAmount - calculatedTotal) > tolerance) {
      return res.status(400).json({
        success: false,
        message: `Total amount mismatch. Expected: ${calculatedTotal.toFixed(2)}, Received: ${totalAmount.toFixed(2)}`
      });
    }
  }
  
  next();
};

// export {
//   // Auth validations
//   validateRegister,
//   validateLogin,
//   validateChangePassword,
//   validateUpdateProfile,

//   // Order validations
//   validateCreateOrder,
//   validateUpdateOrder,
//   validateBulkImport,

//   // Query validations
//   validateOrdersQuery,
//   validateAnalyticsQuery,

//   // Resource validations
//   validateResourceId,

//   // Custom validations
//   validateDateRange,
//   validateOrderTotals,

//   // Utility
//   handleValidationErrors
// };