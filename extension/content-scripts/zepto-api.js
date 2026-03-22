(() => {
  console.log('🛒 Zepto API extractor loaded - Intercepting page requests');

  const platform = "zepto";
  let allOrders = [];
  let seenOrderIds = new Set();

  let firstRequestArgs = null;

  // Track if we've started fetching remaining pages
  let isFetchingRemaining = false;

  // Intercept fetch requests made by the page
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    const url = args[0];

    // Check if this is a Zepto orders API call
    if (typeof url === 'string' && url.includes('api.zepto.com/api/v2/order/')) {
      console.log(`🔍 Intercepted Zepto API call: ${url}`);

      // Save the first request args to reuse for pagination
      if (!firstRequestArgs) {
        firstRequestArgs = args;
      }

      // Call original fetch and intercept response
      return originalFetch.apply(this, args).then(response => {
        // Clone response so we can read it
        const clonedResponse = response.clone();

        clonedResponse.json().then(data => {
          console.log(`📥 Intercepted response from ${url}:`, data);

          // Parse and collect orders
          const orders = parseZeptoAPIResponse(data);
          if (orders.length > 0) {
            orders.forEach(order => {
              if (!seenOrderIds.has(order.orderId)) {
                seenOrderIds.add(order.orderId);
                allOrders.push(order);
              }
            });
            console.log(`📦 Collected ${orders.length} orders. Total: ${allOrders.length}`);
          }

          // Check if there are more pages and fetch them (only once)
          if (!data.endOfList && orders.length > 0 && !isFetchingRemaining) {
            isFetchingRemaining = true;
            console.log('🔄 More pages available, starting pagination...');
            setTimeout(() => {
              fetchRemainingPages();
            }, 500);
          }
        }).catch(err => {
          console.error('Error parsing intercepted response:', err);
        });

        // Return original response for the page to use
        return response;
      });
    }

    // For non-Zepto URLs, just pass through
    return originalFetch.apply(this, args);
  };

  // Trigger button clicks and scroll to load more orders
  async function fetchRemainingPages() {
    console.log('🔄 Starting pagination to load all orders...');
    console.log('💡 Looking for Load More buttons and scrolling to trigger API calls');

    let attempts = 0;
    const maxAttempts = 100;
    let lastOrderCount = allOrders.length;
    let noNewOrdersCount = 0;

    while (attempts < maxAttempts && noNewOrdersCount < 10) {
      attempts++;

      // Look for "Load More" or similar buttons
      const loadMoreButton = findLoadMoreButton();

      if (loadMoreButton) {
        console.log(`🔘 Found "Load More" button, clicking...`);
        loadMoreButton.click();
        await new Promise(resolve => setTimeout(resolve, 1500));
      } else {
        // Scroll to bottom as fallback
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise(resolve => setTimeout(resolve, 800));
      }

      const currentTotal = allOrders.length;

      if (currentTotal > lastOrderCount) {
        console.log(`📦 Attempt ${attempts}: Found new orders. Total: ${currentTotal}`);
        lastOrderCount = currentTotal;
        noNewOrdersCount = 0;
      } else {
        noNewOrdersCount++;
        if (noNewOrdersCount % 3 === 0) {
          console.log(`⏳ Attempt ${attempts}: No new orders (${noNewOrdersCount}/10)...`);
        }
      }

      // Progress report every 10 attempts
      if (attempts % 10 === 0) {
        console.log(`📊 Progress: ${allOrders.length} orders collected after ${attempts} attempts`);
      }
    }

    if (noNewOrdersCount >= 10) {
      console.log(`✅ No new orders after 10 attempts. Finished collecting orders.`);
    } else {
      console.log(`⚠️ Reached maximum attempts (${maxAttempts})`);
    }

    console.log(`✅ Pagination complete. Total: ${allOrders.length} orders`);

    // Check if we might have more orders but the page doesn't support loading them
    if (allOrders.length === 8 && noNewOrdersCount >= 10) {
      console.warn('⚠️ Only 8 orders found. This might be a limitation of the current page.');
      console.warn('💡 TIP: Zepto account page may only show recent orders.');
      console.warn('📱 For complete history, you may need to:');
      console.warn('   1. Check if there\'s a "View All Orders" or "Order History" page');
      console.warn('   2. Navigate to that page and the extension will extract all orders');
      console.warn('   3. Or use the Zepto mobile app which may have full history');
    }

    // Send the complete data
    sendOrdersToExtension();
  }

  // Find "Load More" or pagination buttons
  function findLoadMoreButton() {
    // Common button texts and patterns
    const buttonTexts = [
      'load more',
      'show more',
      'view more',
      'load older',
      'see more',
      'more orders',
      'पुराने ऑर्डर'
    ];

    // Search all buttons
    const buttons = document.querySelectorAll('button, [role="button"], a');

    for (const button of buttons) {
      const text = button.textContent?.toLowerCase() || '';
      const ariaLabel = button.getAttribute('aria-label')?.toLowerCase() || '';

      for (const buttonText of buttonTexts) {
        if (text.includes(buttonText) || ariaLabel.includes(buttonText)) {
          // Make sure button is visible and clickable
          const rect = button.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            return button;
          }
        }
      }
    }

    return null;
  }

  // Also intercept XMLHttpRequest
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    this._url = url;
    return originalXHROpen.apply(this, [method, url, ...rest]);
  };

  XMLHttpRequest.prototype.send = function(...args) {
    if (this._url && this._url.includes('api.zepto.com/api/v2/order/')) {
      console.log(`🔍 Intercepted XHR to: ${this._url}`);

      this.addEventListener('load', function() {
        try {
          const data = JSON.parse(this.responseText);
          console.log(`📥 Intercepted XHR response:`, data);

          const orders = parseZeptoAPIResponse(data);
          if (orders.length > 0) {
            orders.forEach(order => {
              if (!seenOrderIds.has(order.orderId)) {
                seenOrderIds.add(order.orderId);
                allOrders.push(order);
              }
            });
            console.log(`📦 Collected ${orders.length} orders. Total: ${allOrders.length}`);
          }

          // Check if there are more pages and fetch them (only once)
          if (!data.endOfList && orders.length > 0 && !isFetchingRemaining) {
            isFetchingRemaining = true;
            console.log('🔄 More pages available, starting pagination...');
            setTimeout(() => {
              fetchRemainingPages();
            }, 500);
          }
        } catch (err) {
          console.error('Error parsing intercepted XHR:', err);
        }
      });
    }

    return originalXHRSend.apply(this, args);
  };

  // Parse Zepto API response
  function parseZeptoAPIResponse(data) {
    const orders = [];

    try {
      const ordersList = data.orders || [];

      console.log(`🔍 Parser: Found ${ordersList.length} orders in response`);

      ordersList.forEach((order, index) => {
        try {
          const items = (order.productsNamesAndCounts || []).map(product => ({
            name: product.name || 'Unknown Item',
            quantity: product.count || 1,
            price: 0
          }));

          const total = (order.grandTotalAmount || 0) / 100;
          const refundAmount = (order.totalRefundAmount || 0) / 100;

          const parsedOrder = {
            platform: platform,
            orderId: order.id || order.code || `zepto_${Date.now()}_${index}`,
            restaurant: 'Zepto',
            items: items.length > 0 ? items : [{ name: 'Grocery Items', quantity: order.itemQuantityCount || 1 }],
            total: total,
            date: parseZeptoDate(order.placedTime || order.arrivedTime),
            currency: 'INR',
            status: order.status || order.formattedStatus || 'DELIVERED',
            deliveryTime: calculateDeliveryTime(order.placedTime, order.arrivedTime),
            paymentMethod: order.paymentStatus || 'unknown',
            deliveryAddress: 'Unknown Address',
            refundAmount: refundAmount,
            orderCode: order.code,
            storeId: order.storeId,
            rating: order.rating,
            marketplaceType: order.marketplaceType || 'ZEPTO_NOW'
          };

          if (parsedOrder.total > 0) {
            orders.push(parsedOrder);
          } else {
            console.log(`⚠️ Parser: Skipping order ${parsedOrder.orderId} with total ₹${total}`);
          }

        } catch (e) {
          console.error(`❌ Error parsing order at index ${index}:`, e);
        }
      });

      console.log(`✅ Parser: Successfully parsed ${orders.length} orders from ${ordersList.length} entries`);

    } catch (e) {
      console.error('❌ Error parsing Zepto API response:', e);
    }

    return orders;
  }

  function parseZeptoDate(dateString) {
    if (!dateString) return new Date().toISOString();

    try {
      const parsed = new Date(dateString);

      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    } catch (e) {
      console.error('❌ Error parsing date:', e);
    }

    return new Date().toISOString();
  }

  function calculateDeliveryTime(placedTime, arrivedTime) {
    if (!placedTime || !arrivedTime) return null;

    try {
      const placed = new Date(placedTime);
      const arrived = new Date(arrivedTime);

      const diffMs = arrived - placed;
      const diffMinutes = Math.floor(diffMs / 1000 / 60);

      return `${diffMinutes} minutes`;
    } catch (e) {
      return null;
    }
  }

  // Helper function to send orders to extension
  function sendOrdersToExtension() {
    if (allOrders.length > 0) {
      const totalSpent = allOrders.reduce((sum, order) => sum + order.total, 0);
      const avgCost = totalSpent / allOrders.length;

      const summary = {
        total_orders: allOrders.length,
        total_cost_spent: totalSpent,
        average_order_cost: avgCost.toFixed(2),
        most_expensive_order: allOrders.reduce((max, order) =>
          order.total > max.total ? order : max, allOrders[0]),
        least_expensive_order: allOrders.reduce((min, order) =>
          order.total < min.total ? order : min, allOrders[0])
      };

      console.log('📊 Zepto Summary:', summary);
      console.log('🎉 Zepto data extraction complete!');

      // Dispatch event for bridge script
      window.dispatchEvent(new CustomEvent('ZEPTO_ORDERS_READY', {
        detail: {
          platform,
          orders: allOrders
        }
      }));

      console.log(`📤 Dispatched ${allOrders.length} orders from Zepto`);
    } else {
      console.log('ℹ️ No Zepto orders found');
    }
  }

  console.log('✅ Zepto fetch/XHR interception active');

})();
