import Order from '../models/Order.js';
import { v4 as uuidv4 } from 'uuid';

// @desc    Generate anonymous user ID
// @route   POST /api/anonymous/generate-id
// @access  Public
export const generateAnonymousId = async (req, res) => {
  try {
    const anonymousId = uuidv4();
    
    res.status(200).json({
      success: true,
      data: {
        anonymousId,
        dashboardUrl: `${req.protocol}://${req.get('host')}/dashboard/${anonymousId}`
      }
    });
  } catch (error) {
    console.error('Generate ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating anonymous ID',
      error: error.message
    });
  }
};

// Helper function to normalize payment methods
const normalizePaymentMethod = (method) => {
  if (!method) return 'unknown';

  const methodLower = method.toLowerCase().trim();

  // Map various payment method strings to schema enums
  const paymentMethodMap = {
    'credit_card': ['credit', 'credit card', 'cc'],
    'debit_card': ['debit', 'debit card', 'dc'],
    'upi': ['upi', 'google pay', 'gpay', 'phonepe', 'paytm upi', 'bhim'],
    'wallet': ['wallet', 'paytm', 'mobikwik', 'freecharge', 'amazon pay'],
    'netbanking': ['netbanking', 'net banking', 'bank', 'internet banking', 'online banking'],
    'cash_on_delivery': ['cash', 'cod', 'cash on delivery'],
    'other': ['other']
  };

  for (const [enumValue, variants] of Object.entries(paymentMethodMap)) {
    if (variants.some(variant => methodLower.includes(variant))) {
      return enumValue;
    }
  }

  return 'unknown';
};

// @desc    Save scraped orders for anonymous user
// @route   POST /api/anonymous/:userId/orders
// @access  Public
export const saveAnonymousOrders = async (req, res) => {
  try {
    const { userId } = req.params;
    const { orders, platform } = req.body;

    if (!Array.isArray(orders) || orders.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Orders array is required'
      });
    }

    // Use upsert strategy instead of delete & re-insert to avoid data loss
    const processedOrders = orders.map(order => ({
      anonymousUserId: userId,
      platform: platform || order.platform || 'unknown',
      platformOrderId: order.orderId || order.id || Date.now().toString(),
      orderDate: new Date(order.date || order.orderDate || Date.now()),
      restaurantName: order.restaurant || order.restaurantName || 'Unknown Restaurant',
      restaurantAddress: {
        fullAddress: order.restaurantAddress || ''
      },
      cuisine: order.cuisine || '',
      items: Array.isArray(order.items) && order.items.length > 0
        ? order.items.map(item => ({
            name: typeof item === 'string' ? item : (item.name || 'Unknown Item'),
            quantity: item.quantity || 1,
            price: item.price || 0,
            category: item.category || 'main_course'
          }))
        : [{
            name: order.itemName || 'Unknown Item',
            quantity: 1,
            price: order.amount || order.totalAmount || 0,
            category: 'main_course'
          }],
      pricing: {
        itemTotal: order.itemTotal || order.amount || 0,
        deliveryFee: order.deliveryFee || 0,
        platformFee: order.platformFee || 0,
        gst: order.tax || order.gst || 0,
        discount: {
          amount: order.discount || 0
        },
        totalAmount: order.totalAmount || order.amount || 0
      },
      payment: {
        method: normalizePaymentMethod(order.paymentMethod),
        status: 'completed'
      },
      delivery: {
        address: order.deliveryAddress || 'Unknown Address'
      },
      dataQuality: {
        score: 90,
        source: 'extension'
      }
    }));

    // Log first few platformOrderIds for debugging
    console.log(`📝 Sample platformOrderIds:`, processedOrders.slice(0, 3).map(o => ({
      platform: o.platform,
      platformOrderId: o.platformOrderId,
      restaurant: o.restaurantName
    })));

    // Use bulk write with upsert to avoid data loss and improve performance
    const bulkOps = processedOrders.map(order => ({
      updateOne: {
        filter: {
          anonymousUserId: userId,
          platform: order.platform,
          platformOrderId: order.platformOrderId
        },
        update: { $set: order },
        upsert: true
      }
    }));

    const result = await Order.bulkWrite(bulkOps);
    const savedCount = result.upsertedCount + result.modifiedCount;

    console.log(`✅ Upsert result: ${result.upsertedCount} new, ${result.modifiedCount} updated, ${result.matchedCount} matched`);
    console.log(`📊 Total orders in DB for user: ${await Order.countDocuments({ anonymousUserId: userId })}`);

    res.status(201).json({
      success: true,
      message: `Successfully processed ${savedCount} orders (${result.upsertedCount} new, ${result.modifiedCount} updated)`,
      data: {
        ordersCount: savedCount,
        newOrders: result.upsertedCount,
        updatedOrders: result.modifiedCount,
        platform,
        dashboardUrl: `${req.protocol}://${req.get('host')}/dashboard/${userId}`
      }
    });

  } catch (error) {
    console.error('Save orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Error saving orders',
      error: error.message
    });
  }
};

// @desc    Get anonymous user's orders
// @route   GET /api/anonymous/:userId/orders
// @access  Public
export const getAnonymousOrders = async (req, res) => {
  try {
    const { userId } = req.params;
    const { platform, limit = 10000, sort = 'orderDate', order = 'desc' } = req.query;

    const filter = { anonymousUserId: userId };
    if (platform && platform !== 'all') {
      filter.platform = platform;
    }

    const sortObj = {};
    sortObj[sort] = order === 'desc' ? -1 : 1;

    const dbOrders = await Order.find(filter)
      .sort(sortObj)
      .limit(parseInt(limit));

    // Transform orders to match dashboard expectations
    const orders = dbOrders.map(order => ({
      _id: order._id,
      platform: order.platform,
      restaurant: order.restaurantName,
      restaurant_name: order.restaurantName,
      date: order.orderDate,
      order_time: order.orderDate,
      total: order.pricing.totalAmount,
      items: order.items.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price
      })),
      status: order.orderStatus,
      cuisine: order.cuisine,
      deliveryAddress: order.delivery.address,
      paymentMethod: order.payment.method
    }));

    res.status(200).json({
      success: true,
      data: {
        orders,
        count: orders.length
      }
    });

  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching orders',
      error: error.message
    });
  }
};

// @desc    Get anonymous user's dashboard data
// @route   GET /api/anonymous/:userId/dashboard
// @access  Public
export const getAnonymousDashboard = async (req, res) => {
  try {
    const { userId } = req.params;

    // Total stats
    const totalStats = await Order.aggregate([
      { $match: { anonymousUserId: userId } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' },
          totalSavings: { $sum: '$pricing.discount.amount' }
        }
      }
    ]);

    // Platform breakdown
    const platformStats = await Order.aggregate([
      { $match: { anonymousUserId: userId } },
      {
        $group: {
          _id: '$platform',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      },
      { $sort: { totalSpent: -1 } }
    ]);

    // Top restaurants
    const topRestaurants = await Order.aggregate([
      { $match: { anonymousUserId: userId } },
      {
        $group: {
          _id: '$restaurantName',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          averageOrderValue: { $avg: '$pricing.totalAmount' }
        }
      },
      { $sort: { orderCount: -1 } },
      { $limit: 10 }
    ]);

    // Monthly spending trend
    const monthlyTrend = await Order.aggregate([
      { $match: { anonymousUserId: userId } },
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
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Recent orders
    const recentOrders = await Order.find({ anonymousUserId: userId })
      .sort({ orderDate: -1 })
      .limit(5)
      .select('restaurantName platform pricing.totalAmount orderDate');

    const dashboardData = {
      overview: totalStats[0] || {
        totalOrders: 0,
        totalSpent: 0,
        averageOrderValue: 0,
        totalSavings: 0
      },
      platformStats,
      topRestaurants,
      monthlyTrend,
      recentOrders,
      userId
    };

    res.status(200).json({
      success: true,
      data: dashboardData
    });

  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard data',
      error: error.message
    });
  }
};

// @desc    Get analytics for anonymous user
// @route   GET /api/anonymous/:userId/analytics
// @access  Public
export const getAnonymousAnalytics = async (req, res) => {
  try {
    const { userId } = req.params;
    const { type = 'spending-trends' } = req.query;

    let analytics = {};

    switch (type) {
      case 'spending-trends':
        analytics = await Order.aggregate([
          { $match: { anonymousUserId: userId } },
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
          { $sort: { '_id.year': 1, '_id.month': 1 } }
        ]);
        break;

      case 'cuisine-analysis':
        analytics = await Order.aggregate([
          { 
            $match: { 
              anonymousUserId: userId,
              cuisine: { $ne: null, $ne: '' }
            }
          },
          {
            $group: {
              _id: '$cuisine',
              orderCount: { $sum: 1 },
              totalSpent: { $sum: '$pricing.totalAmount' },
              averageOrderValue: { $avg: '$pricing.totalAmount' }
            }
          },
          { $sort: { orderCount: -1 } },
          { $limit: 10 }
        ]);
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid analytics type'
        });
    }

    res.status(200).json({
      success: true,
      data: {
        type,
        analytics
      }
    });

  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching analytics',
      error: error.message
    });
  }
};