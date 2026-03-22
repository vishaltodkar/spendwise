# Internal API

No backend REST API is used. All data is local.

## Chrome Message API (Internal)

Messages sent via `chrome.runtime.sendMessage()`:

| Type | Direction | Description |
|------|-----------|-------------|
| `ORDER_DETECTED` | Content Script -> Background | New orders scraped from a platform |
| `SYNC_ORDERS` | Popup/Dashboard -> Background | Re-trigger content scripts on open tabs |
| `SYNC_COMPLETE` | Background -> Popup | Sync finished, includes `totalTriggered` |
| `ORDERS_UPDATED` | Background -> Dashboard | New orders stored, dashboard should refresh |
| `GET_USER_DATA` | Popup -> Background | Request order count and sync info |
| `FETCH_ZEPTO_ORDERS` | Content Script -> Background | CORS bypass for Zepto API calls |

## IndexedDB Schema

- **Database**: `FoodExpenseTrackerDB` (version 1)
- **Store**: `orders` (autoIncrement key)
- **Unique Index**: `platformOrderId` on `[platform, orderId]`
- **Indexes**: `platform`, `date`, `restaurant`
