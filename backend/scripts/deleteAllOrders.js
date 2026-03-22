import mongoose from 'mongoose';
import Order from '../models/Order.js';
import 'dotenv/config';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/food-expense-tracker';

async function deleteAllOrders() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const count = await Order.countDocuments();
    console.log(`📊 Current order count: ${count}`);
    console.log('\n⚠️  WARNING: This will delete ALL orders!');
    console.log('Deleting in 3 seconds...\n');

    await new Promise(resolve => setTimeout(resolve, 3000));

    const result = await Order.deleteMany({});
    console.log(`🗑️  Deleted ${result.deletedCount} orders`);
    
    console.log('\n✅ All orders deleted. Now re-sync from your browser extension.');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

deleteAllOrders();
