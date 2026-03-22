import mongoose from 'mongoose';
import Order from '../models/Order.js';
import 'dotenv/config';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/food-expense-tracker';

async function checkDuplicates() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get sample orders to see platformOrderId pattern
    const samples = await Order.find().limit(10).select('platform platformOrderId restaurantName orderDate pricing.totalAmount');

    console.log('📋 Sample orders:');
    samples.forEach((order, i) => {
      console.log(`${i + 1}. Platform: ${order.platform}`);
      console.log(`   Order ID: ${order.platformOrderId}`);
      console.log(`   Restaurant: ${order.restaurantName}`);
      console.log(`   Date: ${order.orderDate}`);
      console.log(`   Total: ₹${order.pricing.totalAmount}`);
      console.log('');
    });

    // Check for potential duplicates by restaurant + date + total
    const potentialDups = await Order.aggregate([
      {
        $group: {
          _id: {
            restaurant: '$restaurantName',
            date: '$orderDate',
            total: '$pricing.totalAmount'
          },
          count: { $sum: 1 },
          orderIds: { $push: '$platformOrderId' }
        }
      },
      { $match: { count: { $gt: 1 } } },
      { $limit: 5 }
    ]);

    console.log(`\n🔍 Potential duplicates (same restaurant + date + total): ${potentialDups.length}`);
    potentialDups.forEach((dup, i) => {
      console.log(`\n${i + 1}. ${dup._id.restaurant} - ₹${dup._id.total}`);
      console.log(`   Date: ${dup._id.date}`);
      console.log(`   Count: ${dup.count}`);
      console.log(`   Platform Order IDs: ${dup.orderIds.slice(0, 3).join(', ')}`);
    });

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

checkDuplicates();
