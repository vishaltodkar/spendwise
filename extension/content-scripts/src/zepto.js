import { PlatformExtractor } from '../base/platformExtractor.js';

class ZeptoExtractor extends PlatformExtractor {
  constructor() {
    super({
      platform: 'zepto',
      maxPages: 100,
      pageDelay: 500,
      retries: 3,
      retryDelay: 1000,
      startDelay: 2000
    });
  }

  _usesPageNumbers() { return true; }

  _buildHeaders() {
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

    const xsrf = PlatformExtractor.getCookie('XSRF-TOKEN');
    if (xsrf) headers['x-xsrf-token'] = xsrf;

    const storeId = PlatformExtractor.getCookie('storeId') || PlatformExtractor.getCookie('store_id');
    if (storeId) {
      headers['store_id'] = storeId;
      headers['store_ids'] = storeId;
      headers['storeid'] = storeId;
    }

    const deviceId = PlatformExtractor.getCookie('deviceId') || PlatformExtractor.getCookie('device_id') || crypto.randomUUID();
    headers['device_id'] = deviceId;
    headers['deviceid'] = deviceId;

    headers['session_id'] = crypto.randomUUID();
    headers['sessionid'] = headers['session_id'];

    return headers;
  }

  async fetchPage(pageNumber) {
    const requestId = crypto.randomUUID();
    const headers = {
      ...this._buildHeaders(),
      'request_id': requestId,
      'requestid': requestId
    };

    const response = await fetch(`https://bff-gateway.zepto.com/api/v2/order/?page_number=${pageNumber}`, {
      method: 'GET',
      headers,
      credentials: 'include'
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const orders = data.orders || [];

    return {
      orders,
      cursor: null,
      done: data.endOfList || orders.length === 0
    };
  }

  parseOrder(order) {
    try {
      const total = (order.grandTotalAmount || 0) / 100;
      if (total <= 0) return null;

      const items = (order.productsNamesAndCounts || []).map(p => ({
        name: p.name || 'Unknown Item',
        quantity: p.count || 1,
        price: 0
      }));

      const placedTime = PlatformExtractor.safeDate(order.placedTime);
      const arrivedTime = PlatformExtractor.safeDate(order.arrivedTime);

      let deliveryTime = null;
      if (placedTime && arrivedTime) {
        const ms = new Date(arrivedTime) - new Date(placedTime);
        if (ms > 0) deliveryTime = `${Math.floor(ms / 60000)} minutes`;
      }

      return {
        platform: this.platform,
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
}

new ZeptoExtractor().start();
