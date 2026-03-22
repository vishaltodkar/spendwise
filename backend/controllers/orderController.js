import { validationResult } from 'express-validator';
import Order from '../models/Order.js';
import User from '../models/User.js';
import mongoose from 'mongoose';

// @desc    Get all orders for authenticated user
// @route   GET /api/orders
// @access  Private
export const getOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, platform, startDate, endDate, sortBy = 'orderDate', sortOrder = 'desc' } = req.query;
    
    // Build filter object
    const filter = { userId: req.user.userId };
    
    if (platform && platform !== 'all') {
      filter.platform = platform;
    }
    
    if (startDate || endDate) {
      filter.orderDate = {};
      if (startDate) filter.orderDate.$gte = new Date(startDate);
      if (endDate) filter.orderDate.$lte = new Date(endDate);
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const orders = await Order.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('userId', 'firstName lastName email');

    const totalOrders = await Order.countDocuments(filter);
    const totalPages = Math.ceil(totalOrders / parseInt(limit));

    res.status(200).json({
      success: true,
      data: {
        orders,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalOrders,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1
        }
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

// @desc    Get single order by ID
// @route   GET /api/orders/:id
// @access  Private
export const getOrder = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID'
      });
    }

    const order = await Order.findOne({ 
      _id: id, 
      userId: req.user.userId 
    }).populate('userId', 'firstName lastName email');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    res.status(200).json({
      success: true,
      data: order
    });

  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching order',
      error: error.message
    });
  }
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
export const createOrder = async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    // Add userId to order data
    const orderData = {
      ...req.body,
      userId: req.user.userId
    };

    // Create order
    const order = new Order(orderData);
    await order.save();

    // Update user stats
    const user = await User.findById(req.user.userId);
    if (user) {
      await user.updateStats({
        totalAmount: order.pricing.totalAmount,
        orderDate: order.orderDate,
        restaurantName: order.restaurantName,
        cuisine: order.cuisine
      });
    }

    // Populate user info for response
    await order.populate('userId', 'firstName lastName email');

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order
    });

  } catch (error) {
    console.error('Create order error:', error);
    
    // Handle duplicate platformOrderId
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Order with this platform order ID already exists'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error creating order',
      error: error.message
    });
  }
};

// @desc    Update order
// @route   PUT /api/orders/:id
// @access  Private
export const updateOrder = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID'
      });
    }

    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const order = await Order.findOneAndUpdate(
      { _id: id, userId: req.user.userId },
      req.body,
      { new: true, runValidators: true }
    ).populate('userId', 'firstName lastName email');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Order updated successfully',
      data: order
    });

  } catch (error) {
    console.error('Update order error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating order',
      error: error.message
    });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private
export const deleteOrder = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID'
      });
    }

    const order = await Order.findOneAndDelete({ 
      _id: id, 
      userId: req.user.userId 
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Update user stats (subtract this order)
    const user = await User.findById(req.user.userId);
    if (user) {
      user.stats.totalOrders = Math.max(0, user.stats.totalOrders - 1);
      user.stats.totalSpent = Math.max(0, user.stats.totalSpent - order.pricing.totalAmount);
      if (user.stats.totalOrders > 0) {
        user.stats.averageOrderValue = user.stats.totalSpent / user.stats.totalOrders;
      } else {
        user.stats.averageOrderValue = 0;
      }
      await user.save();
    }

    res.status(200).json({
      success: true,
      message: 'Order deleted successfully'
    });

  } catch (error) {
    console.error('Delete order error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting order',
      error: error.message
    });
  }
};

// @desc    Get orders summary
// @route   GET /api/orders/summary
// @access  Private
export const getOrdersSummary = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { period = 'month' } = req.query;

    let dateFilter = {};
    const now = new Date();

    switch (period) {
      case 'week':
        dateFilter = {
          orderDate: {
            $gte: new Date(now.setDate(now.getDate() - 7))
          }
        };
        break;
      case 'month':
        dateFilter = {
          orderDate: {
            $gte: new Date(now.getFullYear(), now.getMonth(), 1)
          }
        };
        break;
      case 'year':
        dateFilter = {
          orderDate: {
            $gte: new Date(now.getFullYear(), 0, 1)
          }
        };
        break;
      default:
        // All time
        break;
    }

    const summary = await Order.aggregate([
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
          totalSavings: { $sum: '$pricing.discount.amount' }
        }
      }
    ]);

    const platformBreakdown = await Order.aggregate([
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
        $sort: { totalSpent: -1 }
      }
    ]);

    res.status(200).json({
      success: true,
      data: {
        summary: summary[0] || {
          totalOrders: 0,
          totalSpent: 0,
          averageOrderValue: 0,
          totalSavings: 0
        },
        platformBreakdown,
        period
      }
    });

  } catch (error) {
    console.error('Get orders summary error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching orders summary',
      error: error.message
    });
  }
};

// @desc    Bulk import orders
// @route   POST /api/orders/bulk-import
// @access  Private
export const bulkImportOrders = async (req, res) => {
  try {
    const { orders } = req.body;

    if (!Array.isArray(orders) || orders.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Orders array is required'
      });
    }

    // Add userId to all orders
    const ordersWithUserId = orders.map(order => ({
      ...order,
      userId: req.user.userId
    }));

    // Bulk insert orders
    const insertedOrders = await Order.insertMany(ordersWithUserId, { 
      ordered: false // Continue inserting even if some fail
    });

    // Update user stats
    const user = await User.findById(req.user.userId);
    if (user) {
      const totalAmount = insertedOrders.reduce((sum, order) => sum + order.pricing.totalAmount, 0);
      const orderCount = insertedOrders.length;
      
      user.stats.totalOrders += orderCount;
      user.stats.totalSpent += totalAmount;
      user.stats.averageOrderValue = user.stats.totalSpent / user.stats.totalOrders;
      
      // Update last order date
      const lastOrder = insertedOrders.sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate))[0];
      if (lastOrder) {
        user.stats.lastOrderDate = lastOrder.orderDate;
      }
      
      await user.save();
    }

    res.status(201).json({
      success: true,
      message: `Successfully imported ${insertedOrders.length} orders`,
      data: {
        importedCount: insertedOrders.length,
        totalRequested: orders.length
      }
    });

  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({
      success: false,
      message: 'Error importing orders',
      error: error.message
    });
  }
};

// export {
//   getOrders,
//   getOrder,
//   createOrder,
//   updateOrder,
//   deleteOrder,
//   getOrdersSummary,
//   bulkImportOrders
// };