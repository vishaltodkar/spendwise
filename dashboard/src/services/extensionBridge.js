import { getAllOrders } from './localDB.js';

// Check if running inside the Chrome extension context
const isExtension = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;

export async function fetchOrders() {
  if (isExtension) {
    return await getAllOrders();
  }
  // Dev mode fallback — return empty array
  console.warn('Running outside extension context. No order data available.');
  return [];
}

export function triggerSync() {
  if (isExtension) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'SYNC_ORDERS' }, resolve);
    });
  }
  console.warn('Sync not available outside extension context.');
  return Promise.resolve({ success: false, message: 'Not in extension' });
}

export function onOrdersUpdated(callback) {
  if (isExtension && chrome.runtime.onMessage) {
    const listener = (message) => {
      if (message.type === 'ORDERS_UPDATED') {
        callback(message);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }
  return () => {}; // noop cleanup
}
