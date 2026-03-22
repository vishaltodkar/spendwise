// One-time migration from chrome.storage.local to IndexedDB
// Handles both storage formats: nested storedOrders (background.js) and flat orders array (storage.js)

import { addOrders, normalizeOrder } from './database.js';

/**
 * Migrate existing data from chrome.storage.local to IndexedDB.
 * Runs once on extension install/update, then sets a flag to skip on future loads.
 */
export async function migrateToIndexedDB() {
  try {
    const { migrationComplete } = await chrome.storage.local.get('migrationComplete');
    if (migrationComplete) {
      console.log('Migration already complete, skipping.');
      return;
    }

    console.log('Starting migration from chrome.storage.local to IndexedDB...');

    // Read from BOTH storage keys to capture all data
    const { storedOrders = {}, orders = [] } = await chrome.storage.local.get(['storedOrders', 'orders']);

    // Flatten nested storedOrders (background.js format: { platform: [...orders] })
    const flatFromStored = [];
    for (const [platform, platformOrders] of Object.entries(storedOrders)) {
      if (Array.isArray(platformOrders)) {
        platformOrders.forEach(order => {
          flatFromStored.push({ ...order, platform: order.platform || platform });
        });
      }
    }

    // Merge with flat orders array (storage.js format)
    const allOrders = [...flatFromStored, ...orders];

    if (allOrders.length === 0) {
      console.log('No existing orders to migrate.');
      await chrome.storage.local.set({ migrationComplete: true });
      return;
    }

    // Normalize all orders to the canonical shape
    const normalized = allOrders
      .map(normalizeOrder)
      .filter(o => o.total > 0 || o.items.length > 0); // Keep orders with either a total or items

    // Insert into IndexedDB (addOrders handles dedup via unique index)
    const { added, skipped } = await addOrders(normalized);
    console.log(`Migration complete: ${added} orders added, ${skipped} duplicates skipped.`);

    // Mark migration complete
    await chrome.storage.local.set({ migrationComplete: true });

    // Clean up old storage keys (keep as backup for one version)
    // await chrome.storage.local.remove(['storedOrders', 'orders']);

  } catch (error) {
    console.error('Migration failed:', error);
    // Don't set migrationComplete so it retries next time
  }
}
