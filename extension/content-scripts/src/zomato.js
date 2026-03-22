import { PlatformExtractor } from '../base/platformExtractor.js';

class ZomatoExtractor extends PlatformExtractor {
  constructor() {
    super({
      platform: 'zomato',
      maxPages: 30,
      pageDelay: 500,
      retries: 1,
      startDelay: 2000
    });
  }

  _usesPageNumbers() { return true; }

  async fetchPage(pageNumber) {
    const response = await fetch(`https://www.zomato.com/webroutes/user/orders?page=${pageNumber}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'User-Agent': navigator.userAgent
      }
    });

    if (!response.ok) {
      if (pageNumber === 1) throw new Error(`HTTP ${response.status}`);
      return { orders: [], cursor: null, done: true };
    }

    const data = await response.json();
    const orders = this._extractRawOrders(data);
    return {
      orders,
      cursor: null,
      done: orders.length === 0
    };
  }

  _extractRawOrders(data) {
    if (data.sections && data.sections.SECTION_USER_ORDER_HISTORY) {
      const section = data.sections.SECTION_USER_ORDER_HISTORY;
      const entities = data.entities?.ORDER || {};
      if (section.entities && section.entities[0]?.entity_ids) {
        return section.entities[0].entity_ids.map(id => entities[id]).filter(Boolean);
      }
    }
    if (data.orders && Array.isArray(data.orders)) return data.orders;
    if (data.data && data.data.orders) return data.data.orders;
    return [];
  }

  parseOrder(order) {
    if (!order || !(order.orderId || order.order_id)) return null;

    const total = PlatformExtractor.parsePrice(order.totalCost || order.total_cost || order.order_total);
    if (total <= 0) return null;

    return {
      platform: this.platform,
      orderId: (order.orderId || order.order_id).toString(),
      restaurant: order.resInfo?.name || order.restaurant_name || 'Unknown Restaurant',
      items: this._parseItems(order.dishString || order.items),
      total,
      date: this._parseDate(
        order.orderDate || order.order_date || order.order_time ||
        order.orderTime || order.created_at || order.createdAt ||
        order.timestamp || order.time || order.date
      ),
      currency: 'INR',
      status: order.deliveryDetails?.deliveryLabel || order.status || 'Unknown',
      rating: order.rating || order.ratingV2 || null,
      deliveryAddress: order.deliveryDetails?.deliveryAddress || order.delivery_address || '',
      paymentMethod: order.paymentMethod || order.payment_method || ''
    };
  }

  _parseItems(dishString) {
    if (!dishString) return [{ name: 'Unknown Items' }];
    if (typeof dishString === 'string') {
      const items = dishString.split(',').map(item => ({
        name: item.replace(/^\d+\s*x\s*/, '').trim()
      }));
      return items.length > 0 ? items : [{ name: 'Unknown Items' }];
    }
    return [{ name: 'Unknown Items' }];
  }

  _parseDate(orderDate) {
    if (!orderDate) return new Date().toISOString();

    // Unix timestamp
    const fromTimestamp = PlatformExtractor.safeDate(
      typeof orderDate === 'number' ? orderDate : null
    );
    if (fromTimestamp) return fromTimestamp;

    if (typeof orderDate === 'string') {
      // Zomato format: "September 11, 2025 at 01:45 PM"
      const match = orderDate.match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2})\s+(AM|PM)/i);
      if (match) {
        const monthMap = {
          'January': 0, 'February': 1, 'March': 2, 'April': 3, 'May': 4, 'June': 5,
          'July': 6, 'August': 7, 'September': 8, 'October': 9, 'November': 10, 'December': 11
        };
        let hours = parseInt(match[4]);
        if (match[6].toUpperCase() === 'PM' && hours !== 12) hours += 12;
        else if (match[6].toUpperCase() === 'AM' && hours === 12) hours = 0;
        const d = new Date(parseInt(match[3]), monthMap[match[1]], parseInt(match[2]), hours, parseInt(match[5]));
        if (!isNaN(d.getTime())) return d.toISOString();
      }

      const safe = PlatformExtractor.safeDate(orderDate);
      if (safe) return safe;
    }

    return new Date().toISOString();
  }
}

new ZomatoExtractor().start();
