(() => {
  // extension/content-scripts/base/platformExtractor.js
  var PlatformExtractor = class {
    constructor(config) {
      this.platform = config.platform;
      this.maxPages = config.maxPages || 100;
      this.pageDelay = config.pageDelay || 500;
      this.retries = config.retries || 1;
      this.retryDelay = config.retryDelay || 1e3;
      this.startDelay = config.startDelay || 2e3;
    }
    /**
     * Fetch a single page of orders. Must be overridden by subclass.
     * @param {number} pageNumber - 1-based page number
     * @param {*} cursor - pagination cursor from previous page (null for first page)
     * @returns {Promise<{ orders: Array, cursor: *, done: boolean }>}
     *   - orders: raw order objects from API
     *   - cursor: value to pass to next page (null if no more)
     *   - done: true if this is the last page
     */
    async fetchPage(pageNumber, cursor) {
      throw new Error("fetchPage() must be implemented by subclass");
    }
    /**
     * Parse a single raw order into normalized format. Must be overridden.
     * @param {Object} rawOrder - Raw order from API
     * @returns {Object|null} - Normalized order or null to skip
     */
    parseOrder(rawOrder) {
      throw new Error("parseOrder() must be implemented by subclass");
    }
    /**
     * Optional: Run before pagination starts (e.g., check auth).
     * Return false to abort extraction.
     */
    async beforeExtract() {
      return true;
    }
    /**
     * Main extraction loop. Handles pagination, retries, dedup.
     */
    async extractAll() {
      const ready = await this.beforeExtract();
      if (!ready) return [];
      const allOrders = [];
      const seenIds = /* @__PURE__ */ new Set();
      let cursor = null;
      let pageNumber = 1;
      while (pageNumber <= this.maxPages) {
        const result = await this._fetchWithRetry(pageNumber, cursor);
        if (!result) break;
        const { orders: rawOrders, cursor: nextCursor, done } = result;
        if (!rawOrders || rawOrders.length === 0) break;
        for (const raw of rawOrders) {
          const parsed = this.parseOrder(raw);
          if (parsed && parsed.orderId && !seenIds.has(parsed.orderId)) {
            seenIds.add(parsed.orderId);
            allOrders.push(parsed);
          }
        }
        console.log(`${this.platform}: Page ${pageNumber} \u2014 ${rawOrders.length} raw, ${allOrders.length} total unique`);
        if (done) break;
        cursor = nextCursor;
        if (!cursor && !this._usesPageNumbers()) break;
        pageNumber++;
        await this._delay(this.pageDelay);
      }
      return allOrders;
    }
    /**
     * Extract orders and send to background script.
     */
    async extractAndSend() {
      const orders = await this.extractAll();
      if (orders.length > 0) {
        const totalSpent = orders.reduce((sum, o) => sum + (o.total || 0), 0);
        console.log(`${this.platform}: ${orders.length} orders, total \u20B9${Math.round(totalSpent)}`);
        if (typeof chrome !== "undefined" && chrome.runtime) {
          chrome.runtime.sendMessage({
            type: "ORDER_DETECTED",
            platform: this.platform,
            payload: orders
          });
          console.log(`${this.platform}: Sent ${orders.length} orders to background`);
        }
      } else {
        console.log(`${this.platform}: No orders found`);
      }
    }
    /**
     * Start extraction after page load with configurable delay.
     */
    start() {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
          setTimeout(() => this.extractAndSend(), this.startDelay + 1e3);
        });
      } else {
        setTimeout(() => this.extractAndSend(), this.startDelay);
      }
    }
    // --- Internal helpers ---
    /** Override to return true if pagination uses page numbers instead of cursors */
    _usesPageNumbers() {
      return false;
    }
    async _fetchWithRetry(pageNumber, cursor) {
      for (let attempt = 1; attempt <= this.retries; attempt++) {
        try {
          return await this.fetchPage(pageNumber, cursor);
        } catch (err) {
          if (attempt < this.retries) {
            console.log(`${this.platform}: Page ${pageNumber} error (attempt ${attempt}/${this.retries}): ${err.message}`);
            await this._delay(this.retryDelay);
          } else {
            console.error(`${this.platform}: Page ${pageNumber} failed after ${this.retries} attempts: ${err.message}`);
            return null;
          }
        }
      }
      return null;
    }
    _delay(ms) {
      return new Promise((r) => setTimeout(r, ms));
    }
    // --- Common parsing helpers ---
    static parsePrice(value) {
      if (!value) return 0;
      if (typeof value === "number") return value;
      const match = value.toString().match(/₹?\s*(\d+(?:,\d+)?(?:\.\d+)?)/);
      return match ? parseFloat(match[1].replace(/,/g, "")) : 0;
    }
    static safeDate(value) {
      if (!value) return null;
      if (typeof value === "number") {
        const ts = value > 9999999999 ? value : value * 1e3;
        const d = new Date(ts);
        return isNaN(d.getTime()) ? null : d.toISOString();
      }
      try {
        const d = new Date(value);
        return isNaN(d.getTime()) ? null : d.toISOString();
      } catch {
        return null;
      }
    }
    static getCookie(name) {
      const match = document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
      return match ? decodeURIComponent(match[1]) : null;
    }
  };

  // extension/content-scripts/src/swiggy.js
  var SwiggyExtractor = class extends PlatformExtractor {
    constructor() {
      super({
        platform: "swiggy",
        maxPages: 200,
        pageDelay: 300,
        retries: 1,
        startDelay: 2e3
      });
      this._lastOrderId = null;
    }
    async fetchPage(pageNumber) {
      const urls = [
        this._lastOrderId ? `https://prod-api.swiggy.com/api/v4/order/all?order_id=${this._lastOrderId}` : "https://prod-api.swiggy.com/api/v4/order/all",
        this._lastOrderId ? `https://www.swiggy.com/dapi/order/all?order_id=${this._lastOrderId}` : "https://www.swiggy.com/dapi/order/all"
      ];
      let data = null;
      for (const url of urls) {
        try {
          const response = await fetch(url, {
            method: "GET",
            credentials: "include",
            headers: {
              "Accept": "application/json",
              "Content-Type": "application/json",
              "X-Requested-With": "XMLHttpRequest",
              "User-Agent": navigator.userAgent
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
      if (!data) throw new Error("All API endpoints failed");
      let orderData = [];
      if (data.data?.orders) orderData = data.data.orders;
      else if (Array.isArray(data.orders)) orderData = data.orders;
      else if (Array.isArray(data)) orderData = data;
      if (orderData.length > 0) {
        const lastOrder = orderData[orderData.length - 1];
        this._lastOrderId = (lastOrder.order_id || lastOrder.orderId || "").toString();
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
        restaurant: order.restaurant_name || order.restaurantName || "Unknown Restaurant",
        items: this._parseItems(order.order_items || order.items),
        total,
        date: PlatformExtractor.safeDate(order.order_time || order.ordered_time || order.created_at) || (/* @__PURE__ */ new Date()).toISOString(),
        currency: "INR",
        status: order.order_delivery_status || order.order_status || order.status || "delivered",
        deliveryAddress: order.delivery_address?.address || order.deliveryAddress || "",
        paymentMethod: order.payment_method || order.order_payment_method || order.paymentMethod || "",
        rating: order.restaurant_order_rating || order.rating || null,
        deliveryFee: PlatformExtractor.parsePrice(order.delivery_charges || order.deliveryFee),
        tax: PlatformExtractor.parsePrice(order.total_taxes || order.tax || order.order_tax),
        discount: PlatformExtractor.parsePrice(order.total_discount || order.discount || order.order_discount)
      };
    }
    _parseItems(orderItems) {
      if (!orderItems) return [{ name: "Unknown Items" }];
      if (Array.isArray(orderItems)) {
        const items = orderItems.map((item) => ({
          name: item.name || item.item_name || "Unknown Item",
          quantity: parseInt(item.quantity) || item.qty || 1,
          price: PlatformExtractor.parsePrice(item.final_price || item.price || item.total || item.amount)
        }));
        return items.length > 0 ? items : [{ name: "Unknown Items" }];
      }
      if (typeof orderItems === "string") {
        return orderItems.split(",").map((item) => ({
          name: item.replace(/^\d+\s*x\s*/, "").trim(),
          quantity: 1
        }));
      }
      return [{ name: "Unknown Items" }];
    }
    // Override to also run scroll-based extraction on orders page
    async extractAll() {
      const apiOrders = await super.extractAll();
      if (window.location.href.includes("/my-account/orders")) {
        console.log("swiggy: Starting scroll-based extraction for historical orders...");
        const scrollOrders = await this._scrollExtract(new Set(apiOrders.map((o) => o.orderId)));
        return [...apiOrders, ...scrollOrders];
      }
      return apiOrders;
    }
    async _scrollExtract(seenIds) {
      const orders = [];
      let noNewCount = 0;
      let lastCount = 0;
      await this._delay(2e3);
      for (let i = 0; i < 300; i++) {
        document.querySelectorAll('button, [role="button"], a').forEach((btn) => {
          const text = btn.textContent?.toLowerCase() || "";
          if (text.includes("load more") || text.includes("view older") || text.includes("show more")) {
            btn.click();
          }
        });
        const cards = document.querySelectorAll('[class*="order"], a[href*="/order/"], div[class*="Order"]');
        cards.forEach((card) => {
          try {
            const text = card.textContent;
            const idMatch = text.match(/#(\d+)/);
            const orderId = idMatch ? idMatch[1] : null;
            if (!orderId || seenIds.has(orderId)) return;
            const priceMatch = text.match(/₹\s*(\d+(?:,\d+)?(?:\.\d+)?)/);
            const total = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, "")) : 0;
            if (total <= 0) return;
            const restEl = card.querySelector('h3, h4, [class*="restaurant"]');
            seenIds.add(orderId);
            orders.push({
              platform: this.platform,
              orderId,
              restaurant: restEl?.textContent?.trim() || "Unknown Restaurant",
              total,
              date: (/* @__PURE__ */ new Date()).toISOString(),
              currency: "INR",
              items: [{ name: "Items from order" }],
              status: "completed"
            });
          } catch {
          }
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
        if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 100 && noNewCount >= 2) break;
      }
      console.log(`swiggy: Scroll extraction found ${orders.length} additional orders`);
      return orders;
    }
  };
  new SwiggyExtractor().start();
})();
