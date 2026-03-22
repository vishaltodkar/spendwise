(() => {
  console.log('🛒 Blinkit API-based content script loaded');

  const platform = "blinkit";

  // Helper function to extract auth tokens from cookies
  function getAuthFromCookies() {
    const cookies = document.cookie.split(';').reduce((acc, cookie) => {
      const [key, value] = cookie.trim().split('=');
      acc[key] = decodeURIComponent(value);
      return acc;
    }, {});

    // Extract access token from gr_1_accessToken cookie
    const accessToken = cookies.gr_1_accessToken || '';

    // Device ID from gr_1_deviceId cookie
    const deviceId = cookies.gr_1_deviceId || '';

    return { accessToken, deviceId };
  }

  // Helper function to generate auth_key (if needed)
  function generateAuthKey() {
    // This is typically a hash generated client-side
    // For now, we'll use a placeholder - Blinkit might not strictly require this
    return 'c761ec3633c22afad934fb17a66385c1c06c5472b4898b866b7306186d0bb477';
  }

  // Extract ALL orders from Blinkit API using cursor-based pagination
  async function extractOrdersFromAPI() {
    console.log('🚀 Starting Blinkit API extraction with cursor pagination...');
    console.log(`📍 Current URL: ${window.location.href}`);

    // Get authentication tokens
    const { accessToken, deviceId } = getAuthFromCookies();

    if (!accessToken) {
      console.error('❌ No access token found. Please make sure you are logged in to Blinkit.');
      console.error('📱 Navigate to https://blinkit.com and log in, then try again.');
      return [];
    }

    console.log(`✅ Found access token: ${accessToken.substring(0, 20)}...`);
    console.log(`✅ Device ID: ${deviceId}`);

    try {
      let allOrders = [];
      let seenOrderIds = new Set();
      let cursor = null;
      let pageCount = 0;
      const maxPages = 200; // Safety limit

      while (pageCount < maxPages) {
        pageCount++;

        // Build URL with query parameters (Blinkit uses URL params, not POST body!)
        let url = 'https://blinkit.com/v1/layout/order_history';
        const params = new URLSearchParams();

        if (pageCount === 1) {
          // First page: minimal params
          params.append('offset', '0');
          params.append('limit', '10');
          params.append('get_failed_carts_history', 'false');
        } else {
          // Subsequent pages: use cursor in URL params
          params.append('offset', '0');
          params.append('limit', '10');
          if (cursor) {
            params.append('cursor', cursor);
          }
          params.append('get_failed_carts_history', 'false');
          params.append('last_snippet_type', 'order_history_container_vr');
          params.append('last_widget_type', 'order_history_widget');
          params.append('total_entities_processed', String((pageCount - 1) * 10));
        }

        url = `${url}?${params.toString()}`;

        console.log(`🔍 Fetching page ${pageCount}...`, url);

        try {
          const response = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Accept': '*/*',
              'Accept-Language': 'en-US,en-GB;q=0.9,en;q=0.8',
              'Content-Type': 'application/json',
              'access_token': accessToken,
              'auth_key': generateAuthKey(),
              'app_client': 'consumer_web',
              'app_version': '1010101011',
              'device_id': deviceId,
              'platform': 'desktop_web',
              'rn_bundle_version': '1009003012',
              'web_app_version': '1008010016',
              'Origin': 'https://blinkit.com',
              'Referer': 'https://blinkit.com/account/orders',
              'sec-fetch-dest': 'empty',
              'sec-fetch-mode': 'cors',
              'sec-fetch-site': 'same-origin'
            }
            // No body needed - all params are in URL
          });

          if (!response.ok) {
            if (response.status === 401) {
              console.error(`❌ Authentication required. Please log in to Blinkit first.`);
              console.error(`📱 Navigate to https://blinkit.com and log in, then try again.`);
              console.error(`🔑 Make sure you have cookies enabled and you're logged in to https://blinkit.com/account/orders`);
            } else {
              console.error(`❌ Page ${pageCount} failed with status: ${response.status}`);
              const errorText = await response.text();
              console.error(`Error response: ${errorText.substring(0, 200)}`);
            }
            break;
          }

          const data = await response.json();
          console.log(`📥 Received response for page ${pageCount}`, {
            is_success: data.is_success,
            snippets_count: data.response?.snippets?.length || 0,
            has_cursor: !!(data.response?.cursor || data.cursor)
          });

          // Debug: Log snippet types to understand response structure
          if (pageCount === 1) {
            const snippetTypes = (data.response?.snippets || []).map(s => ({
              type: s.snippet_type || s.widget_type || s.type,
              has_cursor: !!(s.cursor || s.data?.cursor)
            }));
            console.log('📋 Debug: Snippet types on page 1:', snippetTypes);
          }

          if (!data.is_success) {
            console.log(`⚠️ API returned is_success: false on page ${pageCount}`);
            console.log(`Response data:`, data);
            break;
          }

          // Parse orders from response
          const pageOrders = parseBlinkitAPIResponse(data);

          if (pageOrders.length === 0) {
            console.log(`✅ API extraction complete: ${allOrders.length} total orders`);
            break;
          }

          // Add unique orders
          let newOrdersCount = 0;
          const pageOrderIds = pageOrders.map(o => o.orderId);

          console.log(`📋 Page ${pageCount} order IDs:`, pageOrderIds);
          console.log(`📋 Already seen order IDs:`, Array.from(seenOrderIds));

          pageOrders.forEach(order => {
            if (!seenOrderIds.has(order.orderId)) {
              seenOrderIds.add(order.orderId);
              allOrders.push(order);
              newOrdersCount++;
            } else {
              console.log(`⚠️ Duplicate detected: ${order.orderId}`);
            }
          });

          console.log(`📦 Page ${pageCount}: Found ${newOrdersCount} new orders (Total: ${allOrders.length})`);

          if (newOrdersCount === 0) {
            console.log(`⚠️ All ${pageOrders.length} orders on page ${pageCount} were duplicates.`);

            // If cursor-based pagination returned duplicates, try offset-based instead
            if (cursor) {
              console.log(`💡 Cursor pagination failed, switching to offset-based pagination...`);
              cursor = null; // Clear cursor to trigger offset-based pagination
              continue; // Try next page with offset
            } else {
              console.log(`⚠️ Stopping pagination - no new orders found.`);
              break;
            }
          }

          // Extract cursor for next page from the last order
          cursor = extractNextCursor(data);

          if (!cursor) {
            console.log(`✅ No more pages. Extraction complete with ${allOrders.length} orders`);
            break;
          }

          // Small delay to be nice to server
          await new Promise(resolve => setTimeout(resolve, 300));

        } catch (e) {
          console.error(`❌ Error on page ${pageCount}:`, e);
          break;
        }
      }

      if (pageCount >= maxPages) {
        console.log(`⚠️ Reached safety limit of ${maxPages} pages. Stopping.`);
      }

      console.log(`🎉 Extraction complete! Total unique orders: ${allOrders.length} (fetched ${pageCount} pages)`);
      return allOrders;

    } catch (error) {
      console.error('❌ Blinkit API extraction failed:', error);
      return [];
    }
  }

  // Extract cursor for next page from response
  function extractNextCursor(data) {
    try {
      // Check if there's a cursor in the response metadata
      const cursor = data.response?.cursor || data.cursor;
      if (cursor) {
        console.log(`📍 Found cursor in response: ${cursor.substring(0, 30)}...`);
        return cursor;
      }

      // Fallback: Extract from snippets
      const snippets = data.response?.snippets || [];

      // Look for load_more snippet which contains the actual cursor
      const loadMoreSnippet = snippets.find(s =>
        s.snippet_type === 'load_more' ||
        s.widget_type === 'load_more' ||
        s.type === 'load_more'
      );

      if (loadMoreSnippet) {
        const snippetCursor = loadMoreSnippet.cursor || loadMoreSnippet.data?.cursor;
        if (snippetCursor) {
          console.log(`📍 Found cursor in load_more snippet: ${snippetCursor.substring(0, 30)}...`);
          return snippetCursor;
        }
      }

      // Find the last order container to get its ID for the next cursor
      const orderContainers = snippets.filter(s => s.widget_type === 'order_history_container_vr');

      if (orderContainers.length === 0) {
        console.log('📍 No order containers found for cursor extraction');
        return null;
      }

      // Check if we have fewer than 10 orders (typical page size) - might be last page
      if (orderContainers.length < 10) {
        console.log(`📍 Only ${orderContainers.length} orders on this page, might be last page`);
        return null;
      }

      const lastOrder = orderContainers[orderContainers.length - 1];

      // Try to extract cursor from the snippet itself
      const snippetCursor = lastOrder.cursor || lastOrder.data?.cursor;
      if (snippetCursor) {
        console.log(`📍 Found cursor in last order snippet: ${snippetCursor.substring(0, 30)}...`);
        return snippetCursor;
      }

      // Get order ID and timestamp for cursor
      const orderId = lastOrder.tracking?.common_attributes?.order_id;
      const createdAt = lastOrder.tracking?.common_attributes?.created_at;

      if (!orderId) {
        console.log('📍 No order ID found in last container');
        return null;
      }

      // Blinkit uses format: base64("p={orderId}")
      const cursorString = `p=${orderId}`;
      const generatedCursor = btoa(cursorString);
      console.log(`📍 Generated cursor: p=${orderId} -> ${generatedCursor}`);
      return generatedCursor;

    } catch (e) {
      console.error('❌ Error extracting cursor:', e);
      return null;
    }
  }

  // Parse Blinkit API response
  function parseBlinkitAPIResponse(data) {
    const orders = [];

    try {
      const snippets = data.response?.snippets || [];

      // Filter for order history containers
      const orderContainers = snippets.filter(s => s.widget_type === 'order_history_container_vr');

      console.log(`🔍 Parser: Found ${orderContainers.length} order containers`);

      orderContainers.forEach((container, index) => {
        try {
          const items = container.data?.items || [];
          const tracking = container.tracking?.common_attributes || {};

          // Extract order details from the header widget
          const headerWidget = items.find(i => i.widget_type === 'image_text_vr_type_header');

          if (!headerWidget) {
            console.log(`⚠️ No header widget found in order ${index}`);
            return;
          }

          const headerData = headerWidget.data;
          const orderId = tracking.order_id || `blinkit_${Date.now()}_${index}`;

          // Extract price from left_underlined_subtitle (e.g., "₹277")
          const priceText = headerData.left_underlined_subtitle?.text || '₹0';
          const total = parseBlinkitPrice(priceText);

          // Extract date from subtitle (e.g., "25 Nov, 1:07 am")
          const dateText = headerData.subtitle?.text || '';
          const date = parseBlinkitDate(dateText);

          // Extract items from horizontal_list widget
          const itemsWidget = items.find(i => i.widget_type === 'horizontal_list');
          const orderItems = extractBlinkitItems(itemsWidget);

          // Extract delivery status from title
          const deliveryStatus = headerData.title?.text || 'Delivered';

          const order = {
            platform: platform,
            orderId: orderId.toString(),
            restaurant: 'Blinkit', // Blinkit is the store
            items: orderItems,
            total: total,
            date: date,
            currency: 'INR',
            status: tracking.order_status || 'DELIVERED',
            deliveryTime: deliveryStatus,
            paymentMethod: 'unknown',
            deliveryAddress: 'Unknown Address'
          };

          if (order.total > 0) {
            orders.push(order);
          } else {
            console.log(`⚠️ Parser: Skipping order ${orderId} with total ₹${total}`);
          }

        } catch (e) {
          console.error(`❌ Error parsing order container ${index}:`, e);
        }
      });

      console.log(`✅ Parser: Successfully parsed ${orders.length} orders from ${orderContainers.length} containers`);

    } catch (e) {
      console.error('❌ Error parsing Blinkit API response:', e);
    }

    return orders;
  }

  // Extract items from horizontal_list widget
  function extractBlinkitItems(itemsWidget) {
    const items = [];

    try {
      if (!itemsWidget) return [{ name: 'Grocery Items' }];

      const horizontalList = itemsWidget.data?.horizontal_item_list || [];

      horizontalList.forEach(item => {
        const itemData = item.data;
        const itemName = itemData.image?.accessibility_text?.text || 'Unknown Item';

        items.push({
          name: itemName,
          quantity: 1 // Blinkit doesn't provide quantity in this response
        });
      });

    } catch (e) {
      console.error('❌ Error extracting items:', e);
    }

    return items.length > 0 ? items : [{ name: 'Grocery Items' }];
  }

  // Helper functions
  function parseBlinkitPrice(priceText) {
    if (!priceText) return 0;

    // Remove ₹ and commas, parse number
    const price = priceText.replace(/[₹,]/g, '').trim();
    const parsed = parseFloat(price);

    return isNaN(parsed) ? 0 : parsed;
  }

  function parseBlinkitDate(dateText) {
    if (!dateText) return new Date().toISOString();

    try {
      // Handle format like "25 Nov, 1:07 am" or "15 Sep, 2:09 pm"
      const currentYear = new Date().getFullYear();

      // Parse the date text
      // Add current year if not present
      const dateWithYear = dateText.includes(currentYear.toString())
        ? dateText
        : `${dateText} ${currentYear}`;

      const parsed = new Date(dateWithYear);

      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }

    } catch (e) {
      console.error('❌ Error parsing date:', e);
    }

    return new Date().toISOString();
  }

  // Main execution
  async function extractAndSend() {
    const orders = await extractOrdersFromAPI();

    if (orders.length > 0) {
      // Calculate summary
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

      console.log('📊 Blinkit API Summary:', summary);
      console.log('🎉 Blinkit data extraction complete!');

      // Send to background script
      chrome.runtime.sendMessage({
        type: "ORDER_DETECTED",
        platform,
        payload: orders
      });

      console.log(`📤 Sent ${orders.length} orders from Blinkit API to background script`);
    } else {
      console.log('ℹ️ No orders found via Blinkit API');
    }
  }

  // Wait for page load and extract orders
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(extractAndSend, 3000);
    });
  } else {
    setTimeout(extractAndSend, 2000);
  }

})();
