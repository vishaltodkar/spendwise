import { PlatformExtractor } from '../base/platformExtractor.js';

class SwiggyExtractor extends PlatformExtractor {
  constructor() {
    super({
      platform: 'swiggy',
      maxPages: 200,
      pageDelay: 300,
      retries: 1,
      startDelay: 2000
    });
    this._lastOrderId = null;
  }

  async fetchPage(pageNumber) {
    const urls = [
      this._lastOrderId
        ? `https://prod-api.swiggy.com/api/v4/order/all?order_id=${this._lastOrderId}`
        : 'https://prod-api.swiggy.com/api/v4/order/all',
      this._lastOrderId
        ? `https://www.swiggy.com/dapi/order/all?order_id=${this._lastOrderId}`
        : 'https://www.swiggy.com/dapi/order/all'
    ];

    let data = null;
    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'User-Agent': navigator.userAgent
          }
        });
        if (response.ok) {
          data = await response.json();
          break;
        }
      } catch {
        continue;
      }
    }

    if (!data) throw new Error('All API endpoints failed');

    let orderData = [];
    if (data.data?.orders) orderData = data.data.orders;
    else if (Array.isArray(data.orders)) orderData = data.orders;
    else if (Array.isArray(data)) orderData = data;

    if (orderData.length > 0) {
      const lastOrder = orderData[orderData.length - 1];
      this._lastOrderId = (lastOrder.order_id || lastOrder.orderId || '').toString();
    }

    return { orders: orderData, cursor: this._lastOrderId, done: orderData.length === 0 };
  }

  parseOrder(order) {
    if (!order || !(order.order_id || order.orderId)) return null;

    const total = PlatformExtractor.parsePrice(
      order.order_total || order.net_total || order.total_amount || order.grand_total
    );
    if (total <= 0) return null;

    return {
      platform: this.platform,
      orderId: (order.order_id || order.orderId).toString(),
      restaurant: order.restaurant_name || order.restaurantName || 'Unknown Restaurant',
      items: this._parseItems(order.order_items || order.items),
      total,
      date: PlatformExtractor.safeDate(order.order_time || order.ordered_time || order.created_at) || new Date().toISOString(),
      currency: 'INR',
      status: order.order_delivery_status || order.order_status || order.status || 'delivered',
      deliveryAddress: order.delivery_address?.address || order.deliveryAddress || '',
      paymentMethod: order.payment_method || order.order_payment_method || order.paymentMethod || '',
      rating: order.restaurant_order_rating || order.rating || null,
      deliveryFee: PlatformExtractor.parsePrice(order.delivery_charges || order.deliveryFee),
      tax: PlatformExtractor.parsePrice(order.total_taxes || order.tax || order.order_tax),
      discount: PlatformExtractor.parsePrice(order.total_discount || order.discount || order.order_discount)
    };
  }

  _parseItems(orderItems) {
    if (!orderItems) return [{ name: 'Unknown Items' }];
    if (Array.isArray(orderItems)) {
      const items = orderItems.map(item => ({
        name: item.name || item.item_name || 'Unknown Item',
        quantity: parseInt(item.quantity) || item.qty || 1,
        price: PlatformExtractor.parsePrice(item.final_price || item.price || item.total || item.amount)
      }));
      return items.length > 0 ? items : [{ name: 'Unknown Items' }];
    }
    if (typeof orderItems === 'string') {
      return orderItems.split(',').map(item => ({
        name: item.replace(/^\d+\s*x\s*/, '').trim(), quantity: 1
      }));
    }
    return [{ name: 'Unknown Items' }];
  }

  // Override to also run scroll-based extraction on orders page
  async extractAll() {
    const apiOrders = await super.extractAll();

    // Phase 2: Scroll extraction only on orders page
    if (window.location.href.includes('/my-account/orders')) {
      console.log('swiggy: Starting scroll-based extraction for historical orders...');
      const scrollOrders = await this._scrollExtract(new Set(apiOrders.map(o => o.orderId)));
      return [...apiOrders, ...scrollOrders];
    }

    return apiOrders;
  }

  async _scrollExtract(seenIds) {
    const orders = [];
    let noNewCount = 0;
    let lastCount = 0;

    await this._delay(2000);

    for (let i = 0; i < 300; i++) {
      // Click load more buttons
      document.querySelectorAll('button, [role="button"], a').forEach(btn => {
        const text = btn.textContent?.toLowerCase() || '';
        if (text.includes('load more') || text.includes('view older') || text.includes('show more')) {
          btn.click();
        }
      });

      // Extract from DOM
      const cards = document.querySelectorAll('[class*="order"], a[href*="/order/"], div[class*="Order"]');
      cards.forEach(card => {
        try {
          const text = card.textContent;
          const idMatch = text.match(/#(\d+)/);
          const orderId = idMatch ? idMatch[1] : null;
          if (!orderId || seenIds.has(orderId)) return;

          const priceMatch = text.match(/₹\s*(\d+(?:,\d+)?(?:\.\d+)?)/);
          const total = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : 0;
          if (total <= 0) return;

          const restEl = card.querySelector('h3, h4, [class*="restaurant"]');
          seenIds.add(orderId);
          orders.push({
            platform: this.platform,
            orderId,
            restaurant: restEl?.textContent?.trim() || 'Unknown Restaurant',
            total,
            date: new Date().toISOString(),
            currency: 'INR',
            items: [{ name: 'Items from order' }],
            status: 'completed'
          });
        } catch {}
      });

      if (orders.length > lastCount) {
        lastCount = orders.length;
        noNewCount = 0;
      } else {
        noNewCount++;
        if (noNewCount >= 5) break;
      }

      window.scrollTo(0, document.body.scrollHeight);
      await this._delay(1500);

      if ((window.innerHeight + window.scrollY) >= document.body.scrollHeight - 100 && noNewCount >= 2) break;
    }

    console.log(`swiggy: Scroll extraction found ${orders.length} additional orders`);
    return orders;
  }
}

new SwiggyExtractor().start();
