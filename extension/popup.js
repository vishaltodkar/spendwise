import { getOrderCount, getTotalSpent, getOrdersByPlatform } from './db/database.js';

document.addEventListener("DOMContentLoaded", async () => {
  const syncBtn = document.getElementById("sync-btn");
  const dashboardBtn = document.getElementById("dashboard-btn");

  await loadUserData();

  // Sync button
  syncBtn.addEventListener("click", async () => {
    showStatus("Scanning open platform tabs...", "info");
    syncBtn.disabled = true;
    syncBtn.textContent = 'Syncing...';

    try {
      const result = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'SYNC_ORDERS' }, resolve);
      });
      showStatus(result.message || 'Sync complete!', result.totalTriggered > 0 ? 'success' : 'info');
      if (result.totalTriggered > 0) {
        setTimeout(loadUserData, 3000);
      }
    } catch (error) {
      showStatus(`Sync failed: ${error.message}`, "error");
    } finally {
      syncBtn.disabled = false;
      syncBtn.textContent = 'Sync Latest Orders';
    }
  });

  // Dashboard button
  dashboardBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/index.html') });
  });
});

async function loadUserData() {
  try {
    const totalOrders = await getOrderCount();
    const totalSpent = await getTotalSpent();
    const statsSection = document.getElementById("stats-section");

    // Get last sync time
    const { lastSyncAt } = await chrome.storage.local.get(['lastSyncAt']);
    const syncTime = lastSyncAt ? timeAgo(new Date(lastSyncAt)) : 'Never';

    if (totalOrders > 0) {
      const avgSpent = totalSpent / totalOrders;

      // Get per-platform counts
      const platforms = ['zomato', 'swiggy', 'blinkit', 'zepto'];
      const platformColors = { zomato: '#E23744', swiggy: '#FC8019', blinkit: '#F7CA00', zepto: '#8B3DFF' };
      let platformHTML = '';

      for (const p of platforms) {
        try {
          const pOrders = await getOrdersByPlatform(p);
          if (pOrders.length > 0) {
            platformHTML += `
              <div class="platform-row">
                <span class="platform-dot" style="background: ${platformColors[p]}"></span>
                <span class="platform-name">${p.charAt(0).toUpperCase() + p.slice(1)}</span>
                <span class="platform-count">${pOrders.length}</span>
              </div>
            `;
          }
        } catch {}
      }

      statsSection.innerHTML = `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">${totalOrders}</div>
            <div class="stat-label">Orders</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">\u20B9${formatNumber(totalSpent)}</div>
            <div class="stat-label">Total</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">\u20B9${formatNumber(avgSpent)}</div>
            <div class="stat-label">Avg</div>
          </div>
        </div>
        ${platformHTML ? `<div class="platform-breakdown">${platformHTML}</div>` : ''}
        <div class="sync-time">Last synced: ${syncTime}</div>
      `;
    } else {
      statsSection.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🍔</div>
          <div class="empty-state-text">No orders yet</div>
          <div class="empty-state-hint">Visit supported platforms to start tracking</div>
        </div>
      `;
    }
  } catch (error) {
    console.error('Error loading user data:', error);
    showStatus("Error loading data", "error");
  }
}

function formatNumber(num) {
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toFixed(0);
}

function timeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function showStatus(message, type = 'info') {
  const statusSection = document.getElementById("status");
  statusSection.innerHTML = `<div class="status-message ${type}">${message}</div>`;
  if (type === 'success') {
    setTimeout(() => { statusSection.innerHTML = ''; }, 3000);
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'SYNC_COMPLETE' || message.type === 'ORDERS_UPDATED') {
    loadUserData();
  }
});
