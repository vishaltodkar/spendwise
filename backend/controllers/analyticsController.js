import Order from '../models/Order.js';
import User from '../models/User.js';
import mongoose from 'mongoose';

// @desc    Get spending trends
// @route   GET /api/analytics/spending-trends
// @access  Private
export const getSpendingTrends = async (req, res) => {
  try {
    const { period = 'monthly', year, months = 12 } = req.query;
    const userId = req.user.userId;

    let groupBy, matchPeriod = {};
    const currentYear = new Date().getFullYear();
    const targetYear = year ? parseInt(year) : currentYear;

    switch (period) {
      case 'daily':
        // Last 30 days
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        groupBy = {
          year: { $year: '$orderDate' },
          month: { $month: '$orderDate' },
          day: { $dayOfMonth: '$orderDate' }
        };
        matchPeriod = {
          orderDate: { $gte: thirtyDaysAgo }
        };
        break;
        
      case 'weekly':
        // Last 12 weeks
        const twelveWeeksAgo = new Date();
        twelveWeeksAgo.setDate(twelveWeeksAgo.getDate() - (12 * 7));
        
        groupBy = {
          year: { $year: '$orderDate' },
          week: { $week: '$orderDate' }
        };
        matchPeriod = {
          orderDate: { $gte: twelveWeeksAgo }
        };
        break;
        
      default: // monthly
        groupBy = {
          year: { $year: '$orderDate' },
          month: { $month: '$orderDate' }
        };
        
        // Get data for specific year or last N months
        if (year) {
          matchPeriod = {
            'analytics.year': targetYear
          };
        } else {
          const monthsAgo = new Date();
          monthsAgo.setMonth(monthsAgo.getMonth() - parseInt(months));
          matchPeriod = {
            orderDate: { $gte: monthsAgo }
          };
        }
    }

    const trends = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...matchPeriod
        }
      },
      {
        $group: {
          _id: groupBy,
          totalSpent: { $sum: '$pricing.totalAmount' },
          orderCount: { $sum: 1 },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          totalSavings: { $sum: '$pricing.discount.amount' },
          platforms: { $addToSet: '$platform' }
        }
      },
      {
        $sort: { 
          '_id.year': 1, 
          '_id.month': 1, 
          '_id.day': 1, 
          '_id.week': 1 
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: trends
    });

  } catch (error) {
    console.error('Get spending trends error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching spending trends',
      error: error.message
    });
  }
};

// @desc    Get platform spending analysis
// @route   GET /api/analytics/platform-spending
// @access  Private
export const getPlatformSpending = async (req, res) => {
  try {
    const { period = 'all' } = req.query;
    const userId = req.user.userId;

    let matchPeriod = {};
    
    if (period !== 'all') {
      const now = new Date();
      switch (period) {
        case 'week':
          matchPeriod = {
            orderDate: { $gte: new Date(now.setDate(now.getDate() - 7)) }
          };
          break;
        case 'month':
          matchPeriod = {
            orderDate: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) }
          };
          break;
        case 'year':
          matchPeriod = {
            orderDate: { $gte: new Date(now.getFullYear(), 0, 1) }
          };
          break;
      }
    }

    const platformSpending = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...matchPeriod
        }
      },
      {
        $group: {
          _id: '$platform',
          totalSpent: { $sum: '$pricing.totalAmount' },
          orderCount: { $sum: 1 },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          totalSavings: { $sum: '$pricing.discount.amount' },
          lastOrder: { $max: '$orderDate' }
        }
      },
      {
        $sort: { totalSpent: -1 }
      }
    ]);

    // Calculate percentages
    const totalSpent = platformSpending.reduce((sum, platform) => sum + platform.totalSpent, 0);
    const platformsWithPercentage = platformSpending.map(platform => ({
      ...platform,
      percentage: totalSpent > 0 ? ((platform.totalSpent / totalSpent) * 100).toFixed(1) : 0
    }));

    res.status(200).json({
      success: true,
      data: {
        platforms: platformsWithPercentage,
        summary: {
          totalSpent,
          totalOrders: platformSpending.reduce((sum, platform) => sum + platform.orderCount, 0),
          platformCount: platformSpending.length
        }
      }
    });

  } catch (error) {
    console.error('Get platform spending error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching platform spending',
      error: error.message
    });
  }
};

// @desc    Get top restaurants
// @route   GET /api/analytics/top-restaurants
// @access  Private
export const getTopRestaurants = async (req, res) => {
  try {
    const { limit = 10, period = 'all' } = req.query;
    const userId = req.user.userId;

    let matchPeriod = {};
    
    if (period !== 'all') {
      const now = new Date();
      switch (period) {
        case 'week':
          matchPeriod = {
            orderDate: { $gte: new Date(now.setDate(now.getDate() - 7)) }
          };
          break;
        case 'month':
          matchPeriod = {
            orderDate: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) }
          };
          break;
        case 'year':
          matchPeriod = {
            orderDate: { $gte: new Date(now.getFullYear(), 0, 1) }
          };
          break;
      }
    }

    const topRestaurants = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...matchPeriod
        }
      },
      {
        $group: {
          _id: {
            restaurantName: '$restaurantName',
            platform: '$platform'
          },
          totalSpent: { $sum: '$pricing.totalAmount' },
          orderCount: { $sum: 1 },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          averageRating: { $avg: '$restaurantRating' },
          cuisine: { $first: '$cuisine' },
          lastOrder: { $max: '$orderDate' },
          totalSavings: { $sum: '$pricing.discount.amount' }
        }
      },
      {
        $sort: { orderCount: -1, totalSpent: -1 }
      },
      {
        $limit: parseInt(limit)
      },
      {
        $project: {
          restaurantName: '$_id.restaurantName',
          platform: '$_id.platform',
          totalSpent: 1,
          orderCount: 1,
          averageOrderValue: { $round: ['$averageOrderValue', 2] },
          averageRating: { $round: ['$averageRating', 1] },
          cuisine: 1,
          lastOrder: 1,
          totalSavings: 1,
          _id: 0
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: topRestaurants
    });

  } catch (error) {
    console.error('Get top restaurants error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching top restaurants',
      error: error.message
    });
  }
};

// @desc    Get order patterns (time analysis)
// @route   GET /api/analytics/order-patterns
// @access  Private
export const getOrderPatterns = async (req, res) => {
  try {
    const userId = req.user.userId;

    // Hour of day patterns
    const hourlyPatterns = await Order.aggregate([
      {
        $match: { userId: new mongoose.Types.ObjectId(userId) }
      },
      {
        $group: {
          _id: '$analytics.hourOfDay',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    // Day of week patterns
    const dailyPatterns = await Order.aggregate([
      {
        $match: { userId: new mongoose.Types.ObjectId(userId) }
      },
      {
        $group: {
          _id: '$analytics.dayOfWeek',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    // Meal type patterns
    const mealTypePatterns = await Order.aggregate([
      {
        $match: { userId: new mongoose.Types.ObjectId(userId) }
      },
      {
        $group: {
          _id: '$analytics.mealType',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      },
      {
        $sort: { orderCount: -1 }
      }
    ]);

    // Weekend vs weekday spending
    const weekendVsWeekday = await Order.aggregate([
      {
        $match: { userId: new mongoose.Types.ObjectId(userId) }
      },
      {
        $group: {
          _id: '$analytics.isWeekend',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      }
    ]);

    // Map day numbers to names
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dailyPatternsWithNames = dailyPatterns.map(pattern => ({
      ...pattern,
      dayName: dayNames[pattern._id]
    }));

    // Map weekend boolean to readable names
    const weekendVsWeekdayReadable = weekendVsWeekday.map(pattern => ({
      ...pattern,
      period: pattern._id ? 'Weekend' : 'Weekday'
    }));

    res.status(200).json({
      success: true,
      data: {
        hourlyPatterns,
        dailyPatterns: dailyPatternsWithNames,
        mealTypePatterns,
        weekendVsWeekday: weekendVsWeekdayReadable
      }
    });

  } catch (error) {
    console.error('Get order patterns error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching order patterns',
      error: error.message
    });
  }
};

// @desc    Get comprehensive dashboard data
// @route   GET /api/analytics/dashboard
// @access  Private
export const getDashboardData = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { period = 'month' } = req.query;

    // Date filter based on period
    let dateFilter = {};
    const now = new Date();

    switch (period) {
      case 'week':
        dateFilter = {
          orderDate: { $gte: new Date(now.setDate(now.getDate() - 7)) }
        };
        break;
      case 'month':
        dateFilter = {
          orderDate: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) }
        };
        break;
      case 'year':
        dateFilter = {
          orderDate: { $gte: new Date(now.getFullYear(), 0, 1) }
        };
        break;
      default:
        // All time
        break;
    }

    // Overview stats
    const overview = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...dateFilter
        }
      },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          totalSavings: { $sum: '$pricing.discount.amount' },
          totalDeliveryFees: { $sum: '$pricing.deliveryFee' },
          totalTaxes: { $sum: '$pricing.gst' }
        }
      }
    ]);

    // Top platform
    const topPlatform = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...dateFilter
        }
      },
      {
        $group: {
          _id: '$platform',
          count: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 1
      }
    ]);

    // Most frequent restaurant
    const topRestaurant = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          ...dateFilter
        }
      },
      {
        $group: {
          _id: '$restaurantName',
          count: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 1
      }
    ]);

    // Recent orders
    const recentOrders = await Order.find({
      userId: new mongoose.Types.ObjectId(userId)
    })
      .sort({ orderDate: -1 })
      .limit(5)
      .select('restaurantName platform pricing.totalAmount orderDate orderStatus');

    // Monthly trend (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const monthlyTrend = await Order.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          orderDate: { $gte: sixMonthsAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$orderDate' },
            month: { $month: '$orderDate' }
          },
          totalSpent: { $sum: '$pricing.totalAmount' },
          orderCount: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);

    const dashboardData = {
      overview: overview[0] || {
        totalOrders: 0,
        totalSpent: 0,
        averageOrderValue: 0,
        totalSavings: 0,
        totalDeliveryFees: 0,
        totalTaxes: 0
      },
      topPlatform: topPlatform[0] || null,
      topRestaurant: topRestaurant[0] || null,
      recentOrders,
      monthlyTrend,
      period
    };

    res.status(200).json({
      success: true,
      data: dashboardData
    });

  } catch (error) {
    console.error('Get dashboard data error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard data',
      error: error.message
    });
  }
};

// @desc    Get cuisine analysis
// @route   GET /api/analytics/cuisine-analysis
// @access  Private
export const getCuisineAnalysis = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { limit = 10 } = req.query;

    const cuisineAnalysis = await Order.aggregate([
      {
        $match: { 
          userId: new mongoose.Types.ObjectId(userId),
          cuisine: { $ne: null, $ne: '' }
        }
      },
      {
        $group: {
          _id: '$cuisine',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          averageRating: { $avg: '$restaurantRating' },
          platforms: { $addToSet: '$platform' },
          restaurants: { $addToSet: '$restaurantName' }
        }
      },
      {
        $addFields: {
          platformCount: { $size: '$platforms' },
          restaurantCount: { $size: '$restaurants' }
        }
      },
      {
        $sort: { orderCount: -1 }
      },
      {
        $limit: parseInt(limit)
      },
      {
        $project: {
          cuisine: '$_id',
          orderCount: 1,
          totalSpent: 1,
          averageOrderValue: { $round: ['$averageOrderValue', 2] },
          averageRating: { $round: ['$averageRating', 1] },
          platformCount: 1,
          restaurantCount: 1,
          _id: 0
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: cuisineAnalysis
    });

  } catch (error) {
    console.error('Get cuisine analysis error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching cuisine analysis',
      error: error.message
    });
  }
};

// export {
//   getSpendingTrends,
//   getPlatformSpending,
//   getTopRestaurants,
//   getOrderPatterns,
//   getDashboardData,
//   getCuisineAnalysis
// };