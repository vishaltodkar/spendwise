(() => {
  console.log('🍔 Swiggy HYBRID content script loaded (API + Scroll fallback)');

  const platform = "swiggy";

  // PHASE 1: Extract ALL orders from API using mobile endpoint
  async function extractOrdersFromAPI() {
    console.log('🚀 PHASE 1: Extracting orders via Swiggy MOBILE API...');
    console.log('💡 Trying mobile API endpoint: prod-api.swiggy.com');

    try {
      let allOrders = [];
      let seenOrderIds = new Set();
      let lastOrderId = null;
      let pageCount = 0;
      const maxPages = 200; // For 999 orders

      while (pageCount < maxPages) {
        pageCount++;

        // Try mobile API endpoint first, fall back to web API
        const urls = [
          // Mobile API endpoint (may have full history)
          lastOrderId
            ? `https://prod-api.swiggy.com/api/v4/order/all?order_id=${lastOrderId}`
            : `https://prod-api.swiggy.com/api/v4/order/all`,
          // Fallback to web API
          lastOrderId
            ? `https://www.swiggy.com/dapi/order/all?order_id=${lastOrderId}`
            : `https://www.swiggy.com/dapi/order/all`
        ];

        let data = null;

        // Try each URL
        for (const tryUrl of urls) {
          try {
            console.log(`🔍 Page ${pageCount}: Trying ${tryUrl.includes('prod-api') ? 'Mobile API' : 'Web API'}`);

            const response = await fetch(tryUrl, {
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
              console.log(`✅ Success with ${tryUrl.includes('prod-api') ? 'Mobile API' : 'Web API'}`);
              break;
            }
          } catch (e) {
            console.log(`⚠️ Failed ${tryUrl.includes('prod-api') ? 'Mobile API' : 'Web API'}, trying next...`);
            continue;
          }
        }

        if (!data) {
          console.error(`❌ All API endpoints failed for page ${pageCount}`);
          break;
        }

        try {

          // Parse orders from response
          const pageOrders = parseSwiggyAPIResponse(data);

          if (pageOrders.length === 0) {
            console.log(`✅ API extraction complete: ${allOrders.length} recent orders`);
            break;
          }

          // Add unique orders
          pageOrders.forEach(order => {
            if (!seenOrderIds.has(order.orderId)) {
              seenOrderIds.add(order.orderId);
              allOrders.push(order);
            }
          });

          // Get cursor for next page
          const lastOrder = pageOrders[pageOrders.length - 1];
          lastOrderId = lastOrder.orderId;

          await new Promise(resolve => setTimeout(resolve, 300));

        } catch (e) {
          console.error(`❌ API error on page ${pageCount}:`, e);
          break;
        }
      }

      console.log(`📊 API Phase Complete: ${allOrders.length} orders extracted`);
      return allOrders;

    } catch (error) {
      console.error('❌ API extraction failed:', error);
      return [];
    }
  }

  // PHASE 2: Scroll-based extraction for historical orders
  async function extractHistoricalOrdersWithScroll(apiOrders) {
    console.log('🚀 PHASE 2: Extracting historical orders via scroll...');
    console.log('💡 Navigate to Swiggy orders page and scroll to load all orders');

    const allOrders = [...apiOrders]; // Start with API orders
    const seenOrderIds = new Set(apiOrders.map(o => o.orderId));
    let lastOrderCount = allOrders.length;
    let noNewOrdersCount = 0;
    const maxScrollAttempts = 300; // For 999 orders
    let scrollAttempts = 0;

    // Scroll extraction only works on the orders page
    if (!window.location.href.includes('/my-account/orders')) {
      return allOrders;
    }

    console.log('🔄 Starting auto-scroll to load historical orders...');

    // Wait for page to load
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Look for "Load More" or "View Older Orders" buttons
    function clickLoadMoreButton() {
      const loadMoreButtons = [
        ...document.querySelectorAll('button'),
        ...document.querySelectorAll('[role="button"]'),
        ...document.querySelectorAll('a')
      ].filter(btn => {
        const text = btn.textContent?.toLowerCase() || '';
        return text.includes('load more') ||
               text.includes('view older') ||
               text.includes('show more') ||
               text.includes('see all');
      });

      if (loadMoreButtons.length > 0) {
        console.log(`🔘 Found ${loadMoreButtons.length} "Load More" buttons, clicking...`);
        loadMoreButtons.forEach(btn => btn.click());
        return true;
      }
      return false;
    }

    while (scrollAttempts < maxScrollAttempts) {
      scrollAttempts++;

      // Try clicking "Load More" button if available
      clickLoadMoreButton();

      // Extract visible orders from DOM
      const newOrders = extractVisibleOrdersFromDOM(seenOrderIds);

      newOrders.forEach(order => {
        allOrders.push(order);
        seenOrderIds.add(order.orderId);
      });

      const currentTotal = allOrders.length;

      if (currentTotal > lastOrderCount) {
        console.log(`📦 Scroll ${scrollAttempts}: Total ${currentTotal} orders (+${currentTotal - lastOrderCount} new)`);
        lastOrderCount = currentTotal;
        noNewOrdersCount = 0;
      } else {
        noNewOrdersCount++;
        if (noNewOrdersCount >= 5) {
          console.log('🛑 No new orders after 5 scrolls, stopping');
          break;
        }
      }

      // Scroll to bottom
      window.scrollTo(0, document.body.scrollHeight);

      // Wait for content to load
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Check if reached bottom
      const scrolledToBottom = (window.innerHeight + window.scrollY) >= document.body.scrollHeight - 100;
      if (scrolledToBottom && noNewOrdersCount >= 2) {
        console.log('📄 Reached bottom of page');
        break;
      }
    }

    console.log(`🎉 Scroll extraction complete! Total: ${allOrders.length} orders`);
    return allOrders;
  }

  // Extract orders from DOM elements
  function extractVisibleOrdersFromDOM(seenOrderIds) {
    // Try multiple selectors to find order cards
    const selectors = [
      '[class*="order"]',
      '[data-testid*="order"]',
      '[class*="OrderCard"]',
      '[class*="_3oLlG"]',
      'a[href*="/order/"]',
      'div[class*="styles_order"]',
      'div[class*="Order"]'
    ];

    let orderCards = [];
    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > orderCards.length) {
        orderCards = elements;
        console.log(`🔍 Found ${elements.length} elements with selector: ${selector}`);
      }
    }

    console.log(`📋 Total order card elements found: ${orderCards.length}`);
    const newOrders = [];

    orderCards.forEach((card) => {
      try {
        // Try to extract order ID from multiple possible locations
        const orderIdElement = card.querySelector('[class*="order-id"], [class*="orderId"], [class*="_3oLlG"]');
        let orderId = orderIdElement?.textContent?.trim() || card.getAttribute('data-order-id');

        // If no order ID found, try to extract from card attributes or text
        if (!orderId) {
          const cardText = card.textContent;
          const orderIdMatch = cardText.match(/#(\d+)/);
          orderId = orderIdMatch ? orderIdMatch[1] : `swiggy_dom_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
        }

        // Skip if already seen
        if (seenOrderIds.has(orderId)) return;

        // Extract restaurant name
        const restaurantElement = card.querySelector('h3, h4, [class*="restaurant"], [class*="Restaurant"]');
        const restaurant = restaurantElement?.textContent?.trim() || 'Unknown Restaurant';

        // Extract price
        const priceElement = card.querySelector('[class*="price"], [class*="total"], [class*="amount"], [class*="₹"]');
        const priceText = priceElement?.textContent?.trim() || '0';
        const priceMatch = priceText.match(/₹\s*(\d+(?:,\d+)?(?:\.\d+)?)/);
        const total = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : 0;

        // Extract date
        const dateElement = card.querySelector('[class*="date"], time, [class*="Date"]');
        const dateText = dateElement?.getAttribute('datetime') || dateElement?.textContent?.trim();
        let date = new Date().toISOString();

        if (dateText) {
          try {
            const parsed = new Date(dateText);
            if (!isNaN(parsed.getTime())) {
              date = parsed.toISOString();
            }
          } catch (e) {
            // Keep default date
          }
        }

        if (total > 0) {
          newOrders.push({
            platform,
            orderId,
            restaurant,
            total,
            date,
            currency: 'INR',
            items: [{ name: 'Items from order' }],
            deliveryAddress: 'Address from order',
            paymentMethod: 'unknown',
            status: 'completed'
          });
        }
      } catch (e) {
        console.log('⚠️ Error extracting order from DOM:', e);
      }
    });

    return newOrders;
  }

  // Parse Swiggy API response (from Phase 1)
  function parseSwiggyAPIResponse(data) {
    const orders = [];

    try {
      let orderData = [];

      if (data.data && data.data.orders) {
        orderData = data.data.orders;
      } else if (data.orders && Array.isArray(data.orders)) {
        orderData = data.orders;
      } else if (Array.isArray(data)) {
        orderData = data;
      }

      orderData.forEach((order, index) => {
        if (order && (order.order_id || order.orderId)) {
          const parsedOrder = {
            platform: platform,
            orderId: (order.order_id || order.orderId).toString(),
            restaurant: order.restaurant_name || order.restaurantName || 'Unknown Restaurant',
            items: parseSwiggyOrderItems(order.order_items || order.items),
            total: parseSwiggyPrice(order.order_total || order.net_total || order.total_amount || order.grand_total),
            date: parseSwiggyOrderDate(order.order_time || order.ordered_time || order.created_at),
            currency: 'INR',
            status: order.order_delivery_status || order.order_status || order.status || 'delivered',
            deliveryAddress: order.delivery_address?.address || order.deliveryAddress || '',
            paymentMethod: order.payment_method || order.order_payment_method || order.paymentMethod || '',
            deliveryTime: order.delivery_time_in_seconds || order.deliveryTime,
            rating: order.restaurant_order_rating || order.rating || null,
            deliveryFee: parseSwiggyPrice(order.delivery_charges || order.deliveryFee),
            tax: parseSwiggyPrice(order.total_taxes || order.tax || order.order_tax),
            discount: parseSwiggyPrice(order.total_discount || order.discount || order.order_discount)
          };

          if (parsedOrder.total > 0) {
            orders.push(parsedOrder);
          }
        }
      });

    } catch (e) {
      console.error('❌ Error parsing API response:', e);
    }

    return orders;
  }

  // Helper functions
  function parseSwiggyOrderItems(orderItems) {
    if (!orderItems) return [{ name: 'Unknown Items' }];

    if (Array.isArray(orderItems)) {
      const items = orderItems.map(item => ({
        name: item.name || item.item_name || 'Unknown Item',
        quantity: parseInt(item.quantity) || item.qty || 1,
        price: parseSwiggyPrice(item.final_price || item.price || item.total || item.amount)
      }));
      return items.length > 0 ? items : [{ name: 'Unknown Items' }];
    }

    if (typeof orderItems === 'string') {
      const items = orderItems.split(',').map(item => ({
        name: item.replace(/^\d+\s*x\s*/, '').trim(),
        quantity: 1
      }));
      return items.length > 0 ? items : [{ name: 'Unknown Items' }];
    }

    return [{ name: 'Unknown Items' }];
  }

  function parseSwiggyPrice(price) {
    if (!price) return 0;
    if (typeof price === 'number') return price;
    if (typeof price === 'string') {
      const priceMatch = price.match(/₹?(\d+(?:,\d+)?(?:\.\d+)?)/);
      return priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : 0;
    }
    return 0;
  }

  function parseSwiggyOrderDate(orderTime) {
    if (!orderTime) return new Date().toISOString();

    if (typeof orderTime === 'string') {
      const parsed = new Date(orderTime);
      return !isNaN(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
    }

    if (typeof orderTime === 'number') {
      const timestamp = orderTime > 1e10 ? orderTime : orderTime * 1000;
      return new Date(timestamp).toISOString();
    }

    return new Date().toISOString();
  }

  // Main execution - HYBRID APPROACH
  async function extractAllOrders() {
    console.log('🎯 Starting HYBRID extraction (API + Scroll)...');
    console.log(`📍 Current URL: ${window.location.href}`);

    // Phase 1: API extraction (recent ~18 orders with full details)
    const apiOrders = await extractOrdersFromAPI();
    console.log(`✅ Phase 1 Complete: ${apiOrders.length} orders from API`);

    // Phase 2: Scroll extraction (historical orders)
    console.log('⏳ Waiting 2 seconds before starting scroll extraction...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    const allOrders = await extractHistoricalOrdersWithScroll(apiOrders);

    console.log(`🎉 HYBRID EXTRACTION COMPLETE!`);
    console.log(`📊 Total orders extracted: ${allOrders.length}`);

    return allOrders;
  }

  // Send orders to background script
  async function extractAndSend() {
    const orders = await extractAllOrders();

    if (orders.length > 0) {
      const totalSpent = orders.reduce((sum, order) => sum + order.total, 0);
      const avgCost = totalSpent / orders.length;

      const summary = {
        total_orders: orders.length,
        total_cost_spent: totalSpent,
        average_order_cost: avgCost.toFixed(2),
        most_expensive_order: orders.reduce((max, order) =>
          order.total > max.total ? order : max, orders[0]),
        least_expensive_order: orders.reduce((min, order) =>
          order.total < min.total ? order : min, orders[0])
      };

      console.log('📊 Swiggy Hybrid Summary:', summary);
      console.log('🎉 Swiggy data extraction complete!');

      // Note: Swiggy web API typically returns only recent orders (~18).
      // Full history requires the mobile app — this is a known Swiggy limitation.

      // Send to background script
      chrome.runtime.sendMessage({
        type: "ORDER_DETECTED",
        platform,
        payload: orders
      });

      console.log(`📤 Sent ${orders.length} orders from Swiggy to background script`);
    } else {
      console.log('ℹ️ No orders found');
    }
  }

  // Auto-start extraction
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(extractAndSend, 3000);
    });
  } else {
    setTimeout(extractAndSend, 2000);
  }

})();
