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

  // extension/content-scripts/src/blinkit.js
  var BlinkitExtractor = class extends PlatformExtractor {
    constructor() {
      super({
        platform: "blinkit",
        maxPages: 200,
        pageDelay: 300,
        retries: 1,
        startDelay: 2e3
      });
      this._accessToken = "";
      this._deviceId = "";
    }
    async beforeExtract() {
      const cookies = document.cookie.split(";").reduce((acc, c) => {
        const [key, value] = c.trim().split("=");
        acc[key] = decodeURIComponent(value || "");
        return acc;
      }, {});
      this._accessToken = cookies.gr_1_accessToken || "";
      this._deviceId = cookies.gr_1_deviceId || "";
      if (!this._accessToken) {
        console.error("blinkit: No access token found. Please log in to Blinkit.");
        return false;
      }
      return true;
    }
    async fetchPage(pageNumber, cursor) {
      const params = new URLSearchParams();
      params.append("offset", "0");
      params.append("limit", "10");
      params.append("get_failed_carts_history", "false");
      if (pageNumber > 1) {
        if (cursor) params.append("cursor", cursor);
        params.append("last_snippet_type", "order_history_container_vr");
        params.append("last_widget_type", "order_history_widget");
        params.append("total_entities_processed", String((pageNumber - 1) * 10));
      }
      const url = `https://blinkit.com/v1/layout/order_history?${params}`;
      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Accept": "*/*",
          "Content-Type": "application/json",
          "access_token": this._accessToken,
          "auth_key": "c761ec3633c22afad934fb17a66385c1c06c5472b4898b866b7306186d0bb477",
          "app_client": "consumer_web",
          "app_version": "1010101011",
          "device_id": this._deviceId,
          "platform": "desktop_web",
          "rn_bundle_version": "1009003012",
          "web_app_version": "1008010016",
          "Origin": "https://blinkit.com",
          "Referer": "https://blinkit.com/account/orders"
        }
      });
      if (!response.ok) {
        if (response.status === 401) {
          console.error("blinkit: Authentication required. Please log in.");
        }
        return { orders: [], cursor: null, done: true };
      }
      const data = await response.json();
      if (!data.is_success) return { orders: [], cursor: null, done: true };
      const snippets = data.response?.snippets || [];
      const orderContainers = snippets.filter((s) => s.widget_type === "order_history_container_vr");
      let nextCursor = data.response?.cursor || data.cursor || null;
      if (!nextCursor) {
        const loadMore = snippets.find(
          (s) => s.snippet_type === "load_more" || s.widget_type === "load_more"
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
        const headerWidget = items.find((i) => i.widget_type === "image_text_vr_type_header");
        if (!headerWidget) return null;
        const headerData = headerWidget.data;
        const orderId = tracking.order_id || `blinkit_${Date.now()}`;
        const total = PlatformExtractor.parsePrice(headerData.left_underlined_subtitle?.text || "\u20B90");
        if (total <= 0) return null;
        const dateText = headerData.subtitle?.text || "";
        const date = this._parseDate(dateText);
        const itemsWidget = items.find((i) => i.widget_type === "horizontal_list");
        const orderItems = this._parseItems(itemsWidget);
        return {
          platform: this.platform,
          orderId: orderId.toString(),
          restaurant: "Blinkit",
          items: orderItems,
          total,
          date,
          currency: "INR",
          status: tracking.order_status || "DELIVERED",
          deliveryTime: headerData.title?.text || "",
          paymentMethod: "unknown",
          deliveryAddress: ""
        };
      } catch {
        return null;
      }
    }
    _parseDate(dateText) {
      if (!dateText) return (/* @__PURE__ */ new Date()).toISOString();
      try {
        const now = /* @__PURE__ */ new Date();
        const year = now.getFullYear();
        const dateWithYear = dateText.includes(year.toString()) ? dateText : `${dateText} ${year}`;
        const parsed = new Date(dateWithYear);
        if (!isNaN(parsed.getTime())) {
          if (parsed > now) {
            parsed.setFullYear(parsed.getFullYear() - 1);
          }
          return parsed.toISOString();
        }
      } catch {
      }
      return (/* @__PURE__ */ new Date()).toISOString();
    }
    _parseItems(itemsWidget) {
      if (!itemsWidget) return [{ name: "Grocery Items" }];
      const list = itemsWidget.data?.horizontal_item_list || [];
      const items = list.map((item) => ({
        name: item.data?.image?.accessibility_text?.text || "Unknown Item",
        quantity: 1
      }));
      return items.length > 0 ? items : [{ name: "Grocery Items" }];
    }
  };
  new BlinkitExtractor().start();
})();
