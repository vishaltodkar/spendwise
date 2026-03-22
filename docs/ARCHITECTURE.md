# Architecture

## Overview

Food Expense Tracker is a self-contained Chrome extension. All data stays on the user's device.

```
Content Scripts (per platform)
    |
    | chrome.runtime.sendMessage({ type: 'ORDER_DETECTED' })
    v
Background Service Worker (background.js)
    |
    | normalizeOrder() -> addOrders()
    v
IndexedDB (FoodExpenseTrackerDB)
    ^
    | getAllOrders()
    |
Dashboard (React extension page at chrome-extension://id/dashboard/index.html)
```

## Components

### Extension (`extension/`)
- **Content Scripts**: Scrape order data from Zomato, Swiggy, Blinkit, Zepto
- **Background Service Worker**: Receives orders, normalizes, stores in IndexedDB
- **Popup**: Shows quick stats, sync button, dashboard link
- **db/**: IndexedDB wrapper (database.js) and migration logic (migrator.js)

### Dashboard (`dashboard/`)
- React + Vite + Tailwind CSS
- Built into `extension/dashboard/` via `npm run build`
- Reads from the same IndexedDB (shared origin with service worker)
- Components: StatsOverview, SpendingChart, PlatformBreakdown, TopRestaurants, OrderTimeline, FilterBar

### Data Flow
1. User visits a food platform (e.g., zomato.com)
2. Content script extracts order history via API/DOM
3. Sends orders to background script via message passing
4. Background normalizes and stores in IndexedDB (dedup via platform+orderId)
5. Dashboard reads from IndexedDB and renders analytics

### Storage
- **IndexedDB** (`FoodExpenseTrackerDB`): All order data
- **chrome.storage.local**: Small config only (lastSyncAt, migrationComplete)
