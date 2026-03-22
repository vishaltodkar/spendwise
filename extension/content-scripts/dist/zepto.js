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

  // extension/content-scripts/src/zepto.js
  var ZeptoExtractor = class extends PlatformExtractor {
    constructor() {
      super({
        platform: "zepto",
        maxPages: 100,
        pageDelay: 500,
        retries: 3,
        retryDelay: 1e3,
        startDelay: 2e3
      });
    }
    _usesPageNumbers() {
      return true;
    }
    _buildHeaders() {
      const headers = {
        "Accept": "application/json, text/plain, */*",
        "auth_from_cookie": "true",
        "auth_revamp_flow": "v2",
        "platform": "WEB",
        "app_sub_platform": "WEB",
        "app_version": "14.9.0",
        "appversion": "14.9.0",
        "tenant": "ZEPTO",
        "source": "DIRECT"
      };
      const xsrf = PlatformExtractor.getCookie("XSRF-TOKEN");
      if (xsrf) headers["x-xsrf-token"] = xsrf;
      const storeId = PlatformExtractor.getCookie("storeId") || PlatformExtractor.getCookie("store_id");
      if (storeId) {
        headers["store_id"] = storeId;
        headers["store_ids"] = storeId;
        headers["storeid"] = storeId;
      }
      const deviceId = PlatformExtractor.getCookie("deviceId") || PlatformExtractor.getCookie("device_id") || crypto.randomUUID();
      headers["device_id"] = deviceId;
      headers["deviceid"] = deviceId;
      headers["session_id"] = crypto.randomUUID();
      headers["sessionid"] = headers["session_id"];
      return headers;
    }
    async fetchPage(pageNumber) {
      const requestId = crypto.randomUUID();
      const headers = {
        ...this._buildHeaders(),
        "request_id": requestId,
        "requestid": requestId
      };
      const response = await fetch(`https://bff-gateway.zepto.com/api/v2/order/?page_number=${pageNumber}`, {
        method: "GET",
        headers,
        credentials: "include"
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
        const items = (order.productsNamesAndCounts || []).map((p) => ({
          name: p.name || "Unknown Item",
          quantity: p.count || 1,
          price: 0
        }));
        const placedTime = PlatformExtractor.safeDate(order.placedTime);
        const arrivedTime = PlatformExtractor.safeDate(order.arrivedTime);
        let deliveryTime = null;
        if (placedTime && arrivedTime) {
          const ms = new Date(arrivedTime) - new Date(placedTime);
          if (ms > 0) deliveryTime = `${Math.floor(ms / 6e4)} minutes`;
        }
        return {
          platform: this.platform,
          orderId: order.id || order.code || `zepto_${Date.now()}`,
          restaurant: "Zepto",
          items: items.length > 0 ? items : [{ name: "Grocery Items", quantity: order.itemQuantityCount || 1, price: 0 }],
          total,
          date: placedTime || (/* @__PURE__ */ new Date()).toISOString(),
          currency: "INR",
          status: order.status || order.formattedStatus || "DELIVERED",
          deliveryTime,
          paymentMethod: order.paymentStatus || "unknown",
          deliveryAddress: "",
          refundAmount: (order.totalRefundAmount || 0) / 100,
          orderCode: order.code,
          storeId: order.storeId,
          rating: order.rating,
          marketplaceType: order.marketplaceType || "ZEPTO_NOW"
        };
      } catch {
        return null;
      }
    }
  };
  new ZeptoExtractor().start();
})();
