// IndexedDB data layer for Spendwise
// Replaces MongoDB backend — all data stays local on user's device

const DB_NAME = 'FoodExpenseTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'orders';

/**
 * Open (or create) the IndexedDB database.
 * Always open a fresh connection per operation — service workers can be killed between calls.
 */
export function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { autoIncrement: true });
        // Unique compound index for dedup: same platform + orderId = same order
        store.createIndex('platformOrderId', ['platform', 'orderId'], { unique: true });
        store.createIndex('platform', 'platform', { unique: false });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('restaurant', 'restaurant', { unique: false });
      }
    };
  });
}

/**
 * Normalize an order from any content script into a consistent shape.
 * Content scripts produce slightly different field names — this standardizes them.
 */
export function normalizeOrder(order) {
  return {
    platform: (order.platform || 'unknown').toLowerCase(),
    orderId: order.orderId || order.order_id || order.platformOrderId || `unknown_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    restaurant: order.restaurant || order.restaurant_name || order.restaurantName || 'Unknown Restaurant',
    items: normalizeItems(order.items),
    total: parseFloat(order.total || order.totalAmount || order.amount || 0),
    date: order.date || order.order_time || order.orderedAt || order.orderDate || new Date().toISOString(),
    currency: order.currency || 'INR',
    status: order.status || 'delivered',
    deliveryAddress: order.deliveryAddress || order.address || '',
    paymentMethod: order.paymentMethod || order.payment_method || 'unknown',
    deliveryFee: parseFloat(order.deliveryFee || 0),
    tax: parseFloat(order.tax || order.gst || 0),
    discount: parseFloat(order.discount || 0),
    rating: order.rating || null,
    cuisine: order.cuisine || '',
    itemTotal: parseFloat(order.itemTotal || order.amount || 0),
    platformFee: parseFloat(order.platformFee || 0),
    storedAt: new Date().toISOString()
  };
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map(item => {
    if (typeof item === 'string') return { name: item, quantity: 1, price: 0 };
    return {
      name: item.name || 'Unknown Item',
      quantity: item.quantity || 1,
      price: parseFloat(item.price || 0)
    };
  });
}

/**
 * Bulk-add orders to IndexedDB with dedup.
 * Returns { added, skipped } counts.
 */
export async function addOrders(orders) {
  if (!orders || orders.length === 0) return { added: 0, skipped: 0 };

  const db = await openDB();
  let added = 0;
  let skipped = 0;

  // Process orders one at a time to handle dedup gracefully
  for (const order of orders) {
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const request = store.add(order);
        request.onsuccess = () => { added++; resolve(); };
        request.onerror = (e) => {
          // ConstraintError = duplicate (platform + orderId already exists)
          if (request.error && request.error.name === 'ConstraintError') {
            e.preventDefault(); // Don't abort the whole transaction
            skipped++;
            resolve();
          } else {
            reject(request.error);
          }
        };
      });
    } catch (err) {
      console.warn('Error adding order:', err);
      skipped++;
    }
  }

  db.close();
  return { added, skipped };
}

/**
 * Get all orders from the database, sorted by date descending.
 */
export async function getAllOrders() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.index('date').getAll();
    request.onsuccess = () => {
      const orders = request.result.reverse(); // newest first
      db.close();
      resolve(orders);
    };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Get orders filtered by platform.
 */
export async function getOrdersByPlatform(platform) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('platform');
    const request = index.getAll(platform.toLowerCase());
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Get total order count.
 */
export async function getOrderCount() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).count();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Get total amount spent across all orders.
 */
export async function getTotalSpent() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.openCursor();
    let total = 0;
    request.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        total += cursor.value.total || 0;
        cursor.continue();
      } else {
        db.close();
        resolve(total);
      }
    };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Delete a single order by its auto-increment key.
 */
export async function deleteOrder(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const request = tx.objectStore(STORE_NAME).delete(key);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Update an existing order by its auto-increment key.
 */
export async function updateOrder(key, data) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put({ ...data }, key);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

/**
 * Delete all orders (for data reset).
 */
export async function clearAllOrders() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const request = tx.objectStore(STORE_NAME).clear();
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
