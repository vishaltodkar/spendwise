// Zepto content script — ISOLATED world
// Fetches all orders from Zepto BFF Gateway API with pagination
// Content scripts on zepto.com share the page's cookie jar (credentials: 'include')
// No fetch/XHR interception, no DOM parsing, no MAIN world injection

(() => {
  const API_BASE = 'https://bff-gateway.zepto.com/api/v2/order/';
  const MAX_PAGES = 100;
  const PAGE_DELAY = 500;
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 1000;

  console.log('Zepto: Starting order fetch...');

  fetchAllOrders().then(orders => {
    if (orders.length > 0) {
      console.log(`Zepto: Sending ${orders.length} orders to extension`);
      chrome.runtime.sendMessage({
        type: 'ORDER_DETECTED',
        platform: 'zepto',
        payload: orders
      });
    } else {
      console.log('Zepto: No orders found');
    }
  });

  // --- Helpers to extract tokens from page cookies ---

  function getCookie(name) {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  }

  function buildHeaders() {
    const headers = {
      'Accept': 'application/json, text/plain, */*',
      'auth_from_cookie': 'true',
      'auth_revamp_flow': 'v2',
      'platform': 'WEB',
      'app_sub_platform': 'WEB',
      'app_version': '14.9.0',
      'appversion': '14.9.0',
      'tenant': 'ZEPTO',
      'source': 'DIRECT'
    };

    // CSRF/XSRF token (double-submit cookie pattern)
    const xsrf = getCookie('XSRF-TOKEN');
    if (xsrf) {
      headers['x-xsrf-token'] = xsrf;
    }

    // Store ID (from cookie or page data)
    const storeId = getCookie('storeId') || getCookie('store_id');
    if (storeId) {
      headers['store_id'] = storeId;
      headers['store_ids'] = storeId;
      headers['storeid'] = storeId;
    }

    // Device ID
    const deviceId = getCookie('deviceId') || getCookie('device_id') ||
      crypto.randomUUID();
    headers['device_id'] = deviceId;
    headers['deviceid'] = deviceId;

    // Session and request IDs
    headers['session_id'] = crypto.randomUUID();
    headers['sessionid'] = headers['session_id'];

    return headers;
  }

  // --- Fetch all orders with pagination ---

  async function fetchAllOrders() {
    const baseHeaders = buildHeaders();
    const allOrders = [];
    const seenIds = new Set();
    let pageNumber = 1;

    while (pageNumber <= MAX_PAGES) {
      // Per-request unique ID
      const requestId = crypto.randomUUID();
      const headers = {
        ...baseHeaders,
        'request_id': requestId,
        'requestid': requestId
      };

      const data = await fetchPage(pageNumber, headers);
      if (!data) break;

      // Debug first page
      if (pageNumber === 1) {
        console.log('Zepto: API response keys:', Object.keys(data));
      }

      const orders = data.orders || [];
      if (orders.length === 0) break;

      for (const order of orders) {
        const parsed = parseOrder(order);
        if (parsed && !seenIds.has(parsed.orderId)) {
          seenIds.add(parsed.orderId);
          allOrders.push(parsed);
        }
      }

      console.log(`Zepto: Page ${pageNumber} — ${orders.length} raw, ${allOrders.length} total`);

      if (data.endOfList) break;

      pageNumber++;
      await delay(PAGE_DELAY);
    }

    return allOrders;
  }

  async function fetchPage(pageNumber, headers) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await fetch(`${API_BASE}?page_number=${pageNumber}`, {
          method: 'GET',
          headers,
          credentials: 'include'
        });

        if (!response.ok) {
          if (attempt < MAX_RETRIES) {
            console.log(`Zepto: Page ${pageNumber} HTTP ${response.status}, retry ${attempt}/${MAX_RETRIES}`);
            await delay(RETRY_DELAY);
            continue;
          }
          console.log(`Zepto: Page ${pageNumber} failed with HTTP ${response.status}`);
          // Log response body for debugging
          try {
            const text = await response.text();
            console.log(`Zepto: Error response: ${text.slice(0, 200)}`);
          } catch {}
          return null;
        }

        return await response.json();
      } catch (err) {
        if (attempt < MAX_RETRIES) {
          console.log(`Zepto: Page ${pageNumber} error: ${err.message}, retry ${attempt}/${MAX_RETRIES}`);
          await delay(RETRY_DELAY);
          continue;
        }
        console.log(`Zepto: Page ${pageNumber} failed — ${err.message}`);
        return null;
      }
    }
    return null;
  }

  // --- Order parser ---

  function parseOrder(order) {
    try {
      const total = (order.grandTotalAmount || 0) / 100;
      if (total <= 0) return null;

      const items = (order.productsNamesAndCounts || []).map(p => ({
        name: p.name || 'Unknown Item',
        quantity: p.count || 1,
        price: 0
      }));

      const placedTime = safeDate(order.placedTime);
      const arrivedTime = safeDate(order.arrivedTime);

      let deliveryTime = null;
      if (placedTime && arrivedTime) {
        const ms = new Date(arrivedTime) - new Date(placedTime);
        if (ms > 0) deliveryTime = `${Math.floor(ms / 60000)} minutes`;
      }

      return {
        platform: 'zepto',
        orderId: order.id || order.code || `zepto_${Date.now()}`,
        restaurant: 'Zepto',
        items: items.length > 0 ? items : [{ name: 'Grocery Items', quantity: order.itemQuantityCount || 1, price: 0 }],
        total,
        date: placedTime || new Date().toISOString(),
        currency: 'INR',
        status: order.status || order.formattedStatus || 'DELIVERED',
        deliveryTime,
        paymentMethod: order.paymentStatus || 'unknown',
        deliveryAddress: '',
        refundAmount: (order.totalRefundAmount || 0) / 100,
        orderCode: order.code,
        storeId: order.storeId,
        rating: order.rating,
        marketplaceType: order.marketplaceType || 'ZEPTO_NOW'
      };
    } catch {
      return null;
    }
  }

  function safeDate(s) {
    if (!s) return null;
    try {
      const d = new Date(s);
      return isNaN(d.getTime()) ? null : d.toISOString();
    } catch {
      return null;
    }
  }

  function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
  }
})();
