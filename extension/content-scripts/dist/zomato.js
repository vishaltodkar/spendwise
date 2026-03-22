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

  // extension/content-scripts/src/zomato.js
  var ZomatoExtractor = class extends PlatformExtractor {
    constructor() {
      super({
        platform: "zomato",
        maxPages: 30,
        pageDelay: 500,
        retries: 1,
        startDelay: 2e3
      });
    }
    _usesPageNumbers() {
      return true;
    }
    async fetchPage(pageNumber) {
      const response = await fetch(`https://www.zomato.com/webroutes/user/orders?page=${pageNumber}`, {
        method: "GET",
        credentials: "include",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
          "User-Agent": navigator.userAgent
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
          return section.entities[0].entity_ids.map((id) => entities[id]).filter(Boolean);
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
        restaurant: order.resInfo?.name || order.restaurant_name || "Unknown Restaurant",
        items: this._parseItems(order.dishString || order.items),
        total,
        date: this._parseDate(
          order.orderDate || order.order_date || order.order_time || order.orderTime || order.created_at || order.createdAt || order.timestamp || order.time || order.date
        ),
        currency: "INR",
        status: order.deliveryDetails?.deliveryLabel || order.status || "Unknown",
        rating: order.rating || order.ratingV2 || null,
        deliveryAddress: order.deliveryDetails?.deliveryAddress || order.delivery_address || "",
        paymentMethod: order.paymentMethod || order.payment_method || ""
      };
    }
    _parseItems(dishString) {
      if (!dishString) return [{ name: "Unknown Items" }];
      if (typeof dishString === "string") {
        const items = dishString.split(",").map((item) => ({
          name: item.replace(/^\d+\s*x\s*/, "").trim()
        }));
        return items.length > 0 ? items : [{ name: "Unknown Items" }];
      }
      return [{ name: "Unknown Items" }];
    }
    _parseDate(orderDate) {
      if (!orderDate) return (/* @__PURE__ */ new Date()).toISOString();
      const fromTimestamp = PlatformExtractor.safeDate(
        typeof orderDate === "number" ? orderDate : null
      );
      if (fromTimestamp) return fromTimestamp;
      if (typeof orderDate === "string") {
        const match = orderDate.match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2})\s+(AM|PM)/i);
        if (match) {
          const monthMap = {
            "January": 0,
            "February": 1,
            "March": 2,
            "April": 3,
            "May": 4,
            "June": 5,
            "July": 6,
            "August": 7,
            "September": 8,
            "October": 9,
            "November": 10,
            "December": 11
          };
          let hours = parseInt(match[4]);
          if (match[6].toUpperCase() === "PM" && hours !== 12) hours += 12;
          else if (match[6].toUpperCase() === "AM" && hours === 12) hours = 0;
          const d = new Date(parseInt(match[3]), monthMap[match[1]], parseInt(match[2]), hours, parseInt(match[5]));
          if (!isNaN(d.getTime())) return d.toISOString();
        }
        const safe = PlatformExtractor.safeDate(orderDate);
        if (safe) return safe;
      }
      return (/* @__PURE__ */ new Date()).toISOString();
    }
  };
  new ZomatoExtractor().start();
})();
