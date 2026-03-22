// Background Service Worker for Spendwise
// Fully local — all data stored in IndexedDB, no backend needed

import { addOrders, normalizeOrder, getOrderCount } from './db/database.js';
import { migrateToIndexedDB } from './db/migrator.js';

// Platform registry — add new platforms here
const PLATFORM_REGISTRY = [
  { name: 'Zomato',  urlPattern: '*://*.zomato.com/*',  script: 'content-scripts/dist/zomato.js' },
  { name: 'Swiggy',  urlPattern: '*://*.swiggy.com/*',  script: 'content-scripts/dist/swiggy.js' },
  { name: 'Blinkit', urlPattern: '*://*.blinkit.com/*', script: 'content-scripts/dist/blinkit.js' },
  { name: 'Zepto',   urlPattern: '*://*.zepto.com/*',   script: 'content-scripts/dist/zepto.js' }
];

// Initialize extension
chrome.runtime.onInstalled.addListener(async () => {
  console.log('Spendwise installed');
  await migrateToIndexedDB();
  await updateBadge();
});

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Message received:', message.type);

  switch (message.type) {
    case 'ORDER_DETECTED':
      handleOrderDetected(message).then(sendResponse);
      return true;

    case 'SYNC_ORDERS':
      handleSyncOrders().then(sendResponse);
      return true;

    case 'GET_USER_DATA':
      getUserData().then(sendResponse);
      return true;
  }
});

// Handle order detection from content scripts (all platforms including Zepto)
async function handleOrderDetected(message) {
  const { platform, payload } = message;

  if (!Array.isArray(payload) || payload.length === 0) {
    console.log(`No orders from ${platform}`);
    return { success: false, message: 'No orders in payload' };
  }

  console.log(`Orders detected from ${platform}: ${payload.length}`);

  // Normalize and store in IndexedDB
  const normalized = payload.map(order => normalizeOrder({ ...order, platform }));
  const { added, skipped } = await addOrders(normalized);

  console.log(`Stored: ${added} new, ${skipped} duplicates from ${platform}`);

  // Update badge
  await updateBadge();

  // Update last sync time
  await chrome.storage.local.set({
    lastSyncAt: new Date().toISOString(),
    lastSyncPlatform: platform,
    lastSyncCount: added
  });

  // Notify dashboard if open
  try {
    chrome.runtime.sendMessage({ type: 'ORDERS_UPDATED', platform, added, skipped });
  } catch (e) {
    // Dashboard might not be open — that's fine
  }

  return { success: true, added, skipped };
}

// Handle sync request from popup — re-trigger content scripts on open tabs
async function handleSyncOrders() {
  console.log('Manual sync requested — scanning open platform tabs');

  let totalTriggered = 0;

  for (const p of PLATFORM_REGISTRY) {
    try {
      const tabs = await chrome.tabs.query({ url: p.urlPattern });
      for (const tab of tabs) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: [p.script]
          });
          totalTriggered++;
          console.log(`Re-triggered ${p.script} on tab ${tab.id}`);
        } catch (err) {
          console.warn(`Failed to inject into tab ${tab.id}:`, err.message);
        }
      }
    } catch (err) {
      console.warn(`Failed to query tabs for ${p.urlPattern}:`, err.message);
    }
  }

  const message = totalTriggered > 0
    ? `Scanning ${totalTriggered} open platform tab(s) for orders...`
    : 'No platform tabs open. Open Zomato, Swiggy, Blinkit, or Zepto first.';

  // Notify popup
  try {
    chrome.runtime.sendMessage({ type: 'SYNC_COMPLETE', totalTriggered, message });
  } catch (e) {
    // Popup might have closed
  }

  return { success: true, totalTriggered, message };
}

// Get user data for popup
async function getUserData() {
  try {
    const totalOrders = await getOrderCount();
    const { lastSyncAt } = await chrome.storage.local.get(['lastSyncAt']);
    return { totalOrders, lastSyncAt };
  } catch (error) {
    console.error('Error getting user data:', error);
    return { totalOrders: 0, lastSyncAt: null };
  }
}

// Update extension badge with order count
async function updateBadge() {
  try {
    const totalOrders = await getOrderCount();
    if (totalOrders > 0) {
      chrome.action.setBadgeText({ text: totalOrders.toString() });
      chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch (error) {
    console.warn('Badge update failed:', error.message);
  }
}

setInterval(updateBadge, 30000);
