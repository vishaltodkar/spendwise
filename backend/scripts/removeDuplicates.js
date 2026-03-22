import mongoose from 'mongoose';
import Order from '../models/Order.js';
import 'dotenv/config';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/food-expense-tracker';

async function removeDuplicates() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    console.log('🔍 Finding duplicate orders...');

    // Find duplicates by restaurant + orderDate + total (since platformOrderId is randomly generated)
    console.log('🔍 Grouping by restaurant + orderDate + total to find duplicates...');
    const duplicates = await Order.aggregate([
      {
        $group: {
          _id: {
            anonymousUserId: '$anonymousUserId',
            platform: '$platform',
            restaurant: '$restaurantName',
            orderDate: '$orderDate',
            total: '$pricing.totalAmount'
          },
          count: { $sum: 1 },
          ids: { $push: '$_id' },
          dates: { $push: '$createdAt' },
          platformOrderIds: { $push: '$platformOrderId' }
        }
      },
      {
        $match: {
          count: { $gt: 1 }
        }
      }
    ]);

    console.log(`📊 Found ${duplicates.length} sets of duplicates`);

    let totalRemoved = 0;

    // For each set of duplicates, keep the oldest one (first created)
    for (const dup of duplicates) {
      console.log(`\n🔧 Processing duplicates for:`);
      console.log(`   Platform: ${dup._id.platform}`);
      console.log(`   Restaurant: ${dup._id.restaurant}`);
      console.log(`   Total: ₹${dup._id.total}`);
      console.log(`   Count: ${dup.count}`);

      // Sort by creation date and keep the first one (oldest)
      const sortedIds = dup.ids.map((id, index) => ({
        id,
        date: dup.dates[index]
      })).sort((a, b) => new Date(a.date) - new Date(b.date));

      // Keep the oldest, remove the rest
      const idsToRemove = sortedIds.slice(1).map(item => item.id);

      if (idsToRemove.length > 0) {
        const result = await Order.deleteMany({
          _id: { $in: idsToRemove }
        });

        console.log(`   ✅ Removed ${result.deletedCount} duplicate(s)`);
        totalRemoved += result.deletedCount;
      }
    }

    console.log(`\n\n🎉 Cleanup complete!`);
    console.log(`📊 Total duplicates removed: ${totalRemoved}`);

    // Get final count
    const finalCount = await Order.countDocuments();
    console.log(`📊 Total orders remaining: ${finalCount}`);

    // Drop existing indexes
    console.log('\n🗑️ Dropping old indexes...');
    await Order.collection.dropIndexes();
    console.log('✅ Old indexes dropped');

    // Rebuild indexes (including the new unique index)
    console.log('🔨 Rebuilding indexes...');
    await Order.createIndexes();
    console.log('✅ Indexes rebuilt with unique constraint');

    console.log('\n✨ All done!');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
    process.exit(0);
  }
}

removeDuplicates();
