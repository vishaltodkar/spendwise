import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  // Anonymous User Support (no authentication required)
  anonymousUserId: {
    type: String,
    required: [true, 'Anonymous user ID is required'],
    index: true
  },
  
  // Optional: Keep userId for future authenticated users
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },

  // Platform Information
  platform: {
    type: String,
    required: [true, 'Platform is required'],
    enum: ['swiggy', 'zomato', 'ubereats', 'foodpanda', 'dominos', 'blinkit', 'zepto', 'bigbasket', 'other'],
    lowercase: true
  },
  
  platformOrderId: {
    type: String,
    required: [true, 'Platform order ID is required'],
    trim: true
  },
  
  // Order Details
  orderDate: {
    type: Date,
    required: [true, 'Order date is required'],
    index: true
  },
  
  orderStatus: {
    type: String,
    enum: ['placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled', 'refunded'],
    default: 'delivered'
  },

  // Restaurant Information
  restaurantName: {
    type: String,
    required: [true, 'Restaurant name is required'],
    trim: true,
    maxlength: [200, 'Restaurant name cannot exceed 200 characters']
  },
  
  restaurantAddress: {
    area: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    fullAddress: { type: String, trim: true }
  },
  
  cuisine: {
    type: String,
    trim: true,
    maxlength: [100, 'Cuisine cannot exceed 100 characters']
  },
  
  restaurantRating: {
    type: Number,
    min: [0, 'Rating cannot be negative'],
    max: [5, 'Rating cannot exceed 5']
  },

  // Food Items
  items: [{
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true
    },
    
    quantity: {
      type: Number,
      required: [true, 'Item quantity is required'],
      min: [1, 'Quantity must be at least 1']
    },
    
    price: {
      type: Number,
      required: [true, 'Item price is required'],
      min: [0, 'Price cannot be negative']
    },
    
    category: {
      type: String,
      enum: ['appetizer', 'main_course', 'dessert', 'beverage', 'sides', 'combo', 'other'],
      default: 'main_course'
    },
    
    customizations: [String],
    
    isVeg: {
      type: Boolean,
      default: null
    }
  }],

  // Pricing Breakdown
  pricing: {
    itemTotal: {
      type: Number,
      required: [true, 'Item total is required'],
      min: [0, 'Item total cannot be negative']
    },
    
    deliveryFee: {
      type: Number,
      default: 0,
      min: [0, 'Delivery fee cannot be negative']
    },
    
    platformFee: {
      type: Number,
      default: 0,
      min: [0, 'Platform fee cannot be negative']
    },
    
    gst: {
      type: Number,
      default: 0,
      min: [0, 'GST cannot be negative']
    },
    
    serviceCharge: {
      type: Number,
      default: 0,
      min: [0, 'Service charge cannot be negative']
    },
    
    packagingCharges: {
      type: Number,
      default: 0,
      min: [0, 'Packaging charges cannot be negative']
    },
    
    discount: {
      amount: { type: Number, default: 0, min: [0, 'Discount amount cannot be negative'] },
      couponCode: { type: String, trim: true },
      discountType: { type: String, enum: ['percentage', 'fixed', 'cashback'], default: 'fixed' }
    },
    
    tip: {
      type: Number,
      default: 0,
      min: [0, 'Tip cannot be negative']
    },
    
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative']
    }
  },

  // Payment Information
  payment: {
    method: {
      type: String,
      enum: ['credit_card', 'debit_card', 'upi', 'wallet', 'netbanking', 'cash_on_delivery', 'other', 'unknown'],
      default: 'unknown'
    },
    
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'refunded'],
      default: 'completed'
    },
    
    transactionId: {
      type: String,
      trim: true
    }
  },

  // Delivery Information
  delivery: {
    address: {
      type: String,
      required: [true, 'Delivery address is required'],
      trim: true
    }
  },

  // Analytics Helper Fields (auto-calculated)
  analytics: {
    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6 // 0 = Sunday, 6 = Saturday
    },
    
    hourOfDay: {
      type: Number,
      min: 0,
      max: 23
    },
    
    mealType: {
      type: String,
      enum: ['breakfast', 'brunch', 'lunch', 'snack', 'dinner', 'late_night']
    },
    
    isWeekend: {
      type: Boolean
    },
    
    month: {
      type: Number,
      min: 1,
      max: 12
    },
    
    year: {
      type: Number
    }
  },

  // Data Quality Score (for scraped/imported data)
  dataQuality: {
    score: {
      type: Number,
      min: 0,
      max: 100,
      default: 100
    },
    
    source: {
      type: String,
      enum: ['manual', 'extension', 'email_parse', 'sms_parse', 'api', 'csv_import'],
      default: 'extension'
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better performance (anonymous user focused)
orderSchema.index({ anonymousUserId: 1, orderDate: -1 });
orderSchema.index({ anonymousUserId: 1, platform: 1 });
orderSchema.index({ anonymousUserId: 1, 'pricing.totalAmount': -1 });
orderSchema.index({ platform: 1, orderDate: -1 });
orderSchema.index({ restaurantName: 1 });
orderSchema.index({ createdAt: -1 });

// IMPORTANT: Unique compound index to prevent duplicates
// Each order is uniquely identified by user + platform + platformOrderId
orderSchema.index(
  { anonymousUserId: 1, platform: 1, platformOrderId: 1 },
  { unique: true }
);

// Pre-save middleware to calculate analytics fields
orderSchema.pre('save', function(next) {
  if (this.orderDate) {
    const date = new Date(this.orderDate);
    this.analytics.dayOfWeek = date.getDay();
    this.analytics.hourOfDay = date.getHours();
    this.analytics.month = date.getMonth() + 1;
    this.analytics.year = date.getFullYear();
    this.analytics.isWeekend = date.getDay() === 0 || date.getDay() === 6;
    
    // Calculate meal type based on hour
    const hour = date.getHours();
    if (hour >= 6 && hour < 10) this.analytics.mealType = 'breakfast';
    else if (hour >= 10 && hour < 12) this.analytics.mealType = 'brunch';
    else if (hour >= 12 && hour < 17) this.analytics.mealType = 'lunch';
    else if (hour >= 17 && hour < 21) this.analytics.mealType = 'dinner';
    else this.analytics.mealType = 'late_night';
  }
  next();
});

const Order = mongoose.model('Order', orderSchema);

export default Order;