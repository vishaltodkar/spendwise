import { PlatformExtractor } from '../base/platformExtractor.js';

class BlinkitExtractor extends PlatformExtractor {
  constructor() {
    super({
      platform: 'blinkit',
      maxPages: 200,
      pageDelay: 300,
      retries: 1,
      startDelay: 2000
    });
    this._accessToken = '';
    this._deviceId = '';
  }

  async beforeExtract() {
    const cookies = document.cookie.split(';').reduce((acc, c) => {
      const [key, value] = c.trim().split('=');
      acc[key] = decodeURIComponent(value || '');
      return acc;
    }, {});

    this._accessToken = cookies.gr_1_accessToken || '';
    this._deviceId = cookies.gr_1_deviceId || '';

    if (!this._accessToken) {
      console.error('blinkit: No access token found. Please log in to Blinkit.');
      return false;
    }
    return true;
  }

  async fetchPage(pageNumber, cursor) {
    const params = new URLSearchParams();
    params.append('offset', '0');
    params.append('limit', '10');
    params.append('get_failed_carts_history', 'false');

    if (pageNumber > 1) {
      if (cursor) params.append('cursor', cursor);
      params.append('last_snippet_type', 'order_history_container_vr');
      params.append('last_widget_type', 'order_history_widget');
      params.append('total_entities_processed', String((pageNumber - 1) * 10));
    }

    const url = `https://blinkit.com/v1/layout/order_history?${params}`;

    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json',
        'access_token': this._accessToken,
        'auth_key': 'c761ec3633c22afad934fb17a66385c1c06c5472b4898b866b7306186d0bb477',
        'app_client': 'consumer_web',
        'app_version': '1010101011',
        'device_id': this._deviceId,
        'platform': 'desktop_web',
        'rn_bundle_version': '1009003012',
        'web_app_version': '1008010016',
        'Origin': 'https://blinkit.com',
        'Referer': 'https://blinkit.com/account/orders'
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        console.error('blinkit: Authentication required. Please log in.');
      }
      return { orders: [], cursor: null, done: true };
    }

    const data = await response.json();
    if (!data.is_success) return { orders: [], cursor: null, done: true };

    const snippets = data.response?.snippets || [];
    const orderContainers = snippets.filter(s => s.widget_type === 'order_history_container_vr');

    // Extract next cursor
    let nextCursor = data.response?.cursor || data.cursor || null;
    if (!nextCursor) {
      const loadMore = snippets.find(s =>
        s.snippet_type === 'load_more' || s.widget_type === 'load_more'
      );
      nextCursor = loadMore?.cursor || loadMore?.data?.cursor || null;
    }
    if (!nextCursor && orderContainers.length >= 10) {
      const lastOrder = orderContainers[orderContainers.length - 1];
      const orderId = lastOrder.tracking?.common_attributes?.order_id;
      if (orderId) nextCursor = btoa(`p=${orderId}`);
    }

    return {
      orders: orderContainers,
      cursor: nextCursor,
      done: orderContainers.length < 10 && !nextCursor
    };
  }

  parseOrder(container) {
    try {
      const items = container.data?.items || [];
      const tracking = container.tracking?.common_attributes || {};
      const headerWidget = items.find(i => i.widget_type === 'image_text_vr_type_header');
      if (!headerWidget) return null;

      const headerData = headerWidget.data;
      const orderId = tracking.order_id || `blinkit_${Date.now()}`;
      const total = PlatformExtractor.parsePrice(headerData.left_underlined_subtitle?.text || '₹0');
      if (total <= 0) return null;

      const dateText = headerData.subtitle?.text || '';
      const date = this._parseDate(dateText);

      // Extract items from horizontal_list
      const itemsWidget = items.find(i => i.widget_type === 'horizontal_list');
      const orderItems = this._parseItems(itemsWidget);

      return {
        platform: this.platform,
        orderId: orderId.toString(),
        restaurant: 'Blinkit',
        items: orderItems,
        total,
        date,
        currency: 'INR',
        status: tracking.order_status || 'DELIVERED',
        deliveryTime: headerData.title?.text || '',
        paymentMethod: 'unknown',
        deliveryAddress: ''
      };
    } catch {
      return null;
    }
  }

  _parseDate(dateText) {
    if (!dateText) return new Date().toISOString();
    try {
      const now = new Date();
      const year = now.getFullYear();
      const dateWithYear = dateText.includes(year.toString()) ? dateText : `${dateText} ${year}`;
      const parsed = new Date(dateWithYear);
      if (!isNaN(parsed.getTime())) {
        // Fix December/January rollover: if parsed date is in the future, subtract a year
        if (parsed > now) {
          parsed.setFullYear(parsed.getFullYear() - 1);
        }
        return parsed.toISOString();
      }
    } catch {}
    return new Date().toISOString();
  }

  _parseItems(itemsWidget) {
    if (!itemsWidget) return [{ name: 'Grocery Items' }];
    const list = itemsWidget.data?.horizontal_item_list || [];
    const items = list.map(item => ({
      name: item.data?.image?.accessibility_text?.text || 'Unknown Item',
      quantity: 1
    }));
    return items.length > 0 ? items : [{ name: 'Grocery Items' }];
  }
}

new BlinkitExtractor().start();
