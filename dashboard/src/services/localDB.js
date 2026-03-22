// IndexedDB read operations for the dashboard.
// Shares the same database as the extension's background script (same origin).

const DB_NAME = 'FoodExpenseTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'orders';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { autoIncrement: true });
        store.createIndex('platformOrderId', ['platform', 'orderId'], { unique: true });
        store.createIndex('platform', 'platform', { unique: false });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('restaurant', 'restaurant', { unique: false });
      }
    };
  });
}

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

export async function getOrderCount() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).count();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
