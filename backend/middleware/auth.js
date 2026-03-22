import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// @desc    Protect routes - Authentication middleware
export const protect = async (req, res, next) => {
  try {
    let token;

    // Check if token exists in Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Check if token exists in cookies (for web applications)
    else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route. No token provided.'
      });
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Check if user still exists
      const user = await User.findById(decoded.userId);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'The user belonging to this token no longer exists'
        });
      }

      // Check if user account is active
      if (!user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'Your account has been deactivated. Please contact support.'
        });
      }

      // Add user info to request object
      req.user = {
        userId: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        subscription: user.subscription
      };

      next();
    } catch (error) {
      console.error('Token verification error:', error);
      
      if (error.name === 'JsonWebTokenError') {
        return res.status(401).json({
          success: false,
          message: 'Invalid token'
        });
      } else if (error.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Token has expired'
        });
      } else {
        return res.status(401).json({
          success: false,
          message: 'Token verification failed'
        });
      }
    }
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error in authentication',
      error: error.message
    });
  }
};

// @desc    Grant access to specific subscription plans
export const restrictTo = (...plans) => {
  return (req, res, next) => {
    const userPlan = req.user.subscription?.plan || 'free';
    
    if (!plans.includes(userPlan)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. This feature requires ${plans.join(' or ')} subscription.`,
        currentPlan: userPlan,
        requiredPlans: plans
      });
    }
    
    next();
  };
};

// @desc    Optional authentication - doesn't block if no token
export const optionalAuth = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId);
        
        if (user && user.isActive) {
          req.user = {
            userId: user._id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            subscription: user.subscription
          };
        }
      } catch (error) {
        // Token invalid, but continue without user
        console.log('Optional auth: Invalid token, continuing without user');
      }
    }

    next();
  } catch (error) {
    console.error('Optional auth middleware error:', error);
    next(); // Continue even if error
  }
};

// @desc    Check if user owns the resource (for user-specific data)
export const checkResourceOwnership = (resourceUserIdField = 'userId') => {
  return async (req, res, next) => {
    try {
      const resourceUserId = req.params[resourceUserIdField] || req.body[resourceUserIdField];
      const authenticatedUserId = req.user.userId;

      if (!resourceUserId) {
        return res.status(400).json({
          success: false,
          message: 'Resource user ID not found'
        });
      }

      if (resourceUserId.toString() !== authenticatedUserId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to access this resource'
        });
      }

      next();
    } catch (error) {
      console.error('Resource ownership check error:', error);
      res.status(500).json({
        success: false,
        message: 'Error checking resource ownership',
        error: error.message
      });
    }
  };
};

// @desc    Rate limiting per user (additional to global rate limiting)
export const userRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const userRequests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next(); // Skip if no user (handled by other middleware)
    }

    const userId = req.user.userId.toString();
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get user's request history
    let userRequestHistory = userRequests.get(userId) || [];
    
    // Remove old requests outside the window
    userRequestHistory = userRequestHistory.filter(timestamp => timestamp > windowStart);
    
    // Check if limit exceeded
    if (userRequestHistory.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        message: `Too many requests. User limit: ${maxRequests} requests per ${windowMs / 60000} minutes.`,
        retryAfter: Math.ceil((Math.min(...userRequestHistory) + windowMs - now) / 1000)
      });
    }

    // Add current request
    userRequestHistory.push(now);
    userRequests.set(userId, userRequestHistory);

    // Clean up old entries periodically
    if (Math.random() < 0.01) { // 1% chance
      for (const [key, requests] of userRequests.entries()) {
        const filteredRequests = requests.filter(timestamp => timestamp > windowStart);
        if (filteredRequests.length === 0) {
          userRequests.delete(key);
        } else {
          userRequests.set(key, filteredRequests);
        }
      }
    }

    next();
  };
};

// export {
//   protect,
//   restrictTo,
//   optionalAuth,
//   checkResourceOwnership,
//   userRateLimit
// };