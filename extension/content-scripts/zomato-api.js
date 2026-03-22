(() => {
  console.log('🍕 Zomato API-based content script loaded (with pagination support)');
  
  const platform = "zomato";
  
  // Extract orders from Zomato API with pagination support
  async function extractOrdersFromAPI() {
    console.log('🚀 Starting Zomato API extraction with pagination...');
    
    try {
      const baseUrl = '/webroutes/user/orders';
      let allOrders = [];
      let page = 1;
      let hasMorePages = true;
      const maxPages = 30; // Increased to get all 260 orders (260÷10=26 pages)
      
      // Fetch all pages of orders
      while (hasMorePages && page <= maxPages) {
        try {
          console.log(`🔍 Fetching Zomato orders page ${page}...`);
          
          const response = await fetch(`https://www.zomato.com${baseUrl}?page=${page}`, {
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
            const data = await response.json();
            console.log(`✅ Page ${page} response structure:`, Object.keys(data));
            
            // Parse the orders from API response
            const pageOrders = parseZomatoAPIResponse(data);
            
            if (pageOrders.length > 0) {
              allOrders.push(...pageOrders);
              console.log(`📦 Found ${pageOrders.length} orders on page ${page} (Total: ${allOrders.length})`);
              page++;
              
              // Add delay between requests to be nice to the server
              await new Promise(resolve => setTimeout(resolve, 500));
            } else {
              console.log(`📄 No orders on page ${page}, pagination complete`);
              hasMorePages = false;
            }
          } else {
            console.log(`❌ Page ${page} failed with status ${response.status}`);
            if (page === 1) {
              // If first page fails, try fallback methods
              console.log('🔄 First page failed, trying fallback methods...');
              return await interceptZomatoAPIRequests();
            }
            hasMorePages = false;
          }
        } catch (e) {
          console.log(`⚠️ Page ${page} error:`, e.message);
          if (page === 1) {
            return await interceptZomatoAPIRequests();
          }
          hasMorePages = false;
        }
      }
      
      console.log(`🎉 Pagination complete! Total orders extracted: ${allOrders.length}`);
      return allOrders;
      
    } catch (error) {
      console.error('❌ Zomato API extraction failed:', error);
      return await interceptZomatoAPIRequests();
    }
  }
  
  // Parse Zomato API response to extract orders
  function parseZomatoAPIResponse(data) {
    const orders = [];
    
    try {
      let orderData = [];
      
      if (data.sections && data.sections.SECTION_USER_ORDER_HISTORY) {
        // Format from your discovered structure
        const section = data.sections.SECTION_USER_ORDER_HISTORY;
        const entities = data.entities?.ORDER || {};
        
        console.log(`📊 Found section with ${section.count || 0} total orders, processing current page...`);
        
        if (section.entities && section.entities[0]?.entity_ids) {
          orderData = section.entities[0].entity_ids.map(id => entities[id]).filter(Boolean);
          console.log(`🔍 Processing ${orderData.length} order entities from page`);
        }
      } else if (data.orders && Array.isArray(data.orders)) {
        orderData = data.orders;
      } else if (data.data && data.data.orders) {
        orderData = data.data.orders;
      }
      
      // Convert to our format
      orderData.forEach((order, index) => {
        if (order && (order.orderId || order.order_id)) {
          // Log all available date fields for debugging
          const dateFields = {
            orderDate: order.orderDate,
            order_date: order.order_date,
            order_time: order.order_time,
            orderTime: order.orderTime,
            created_at: order.created_at,
            createdAt: order.createdAt,
            timestamp: order.timestamp,
            time: order.time,
            date: order.date
          };

          const parsedOrder = {
            platform: platform,
            orderId: (order.orderId || order.order_id).toString(),
            restaurant: order.resInfo?.name || order.restaurant_name || 'Unknown Restaurant',
            items: parseOrderItems(order.dishString || order.items),
            total: parsePrice(order.totalCost || order.total_cost || order.order_total),
            date: parseOrderDate(
              order.orderDate ||
              order.order_date ||
              order.order_time ||
              order.orderTime ||
              order.created_at ||
              order.createdAt ||
              order.timestamp ||
              order.time ||
              order.date
            ),
            currency: 'INR',
            status: order.deliveryDetails?.deliveryLabel || order.status || 'Unknown',
            // Additional data
            rating: order.rating || order.ratingV2 || null,
            address: order.deliveryDetails?.deliveryAddress || order.delivery_address || '',
            paymentMethod: order.paymentMethod || order.payment_method || ''
          };

          if (parsedOrder.total > 0) {
            orders.push(parsedOrder);
            console.log(`✅ Order ${index + 1}: ${parsedOrder.restaurant} - ₹${parsedOrder.total} on ${parsedOrder.date}`);
          } else {
            console.log(`⚠️ Skipped order ${index + 1}: ₹0 total`);
          }
        }
      });
      
    } catch (e) {
      console.error('❌ Error parsing Zomato API response:', e);
    }
    
    return orders;
  }
  
  // Intercept existing API calls as fallback
  function interceptZomatoAPIRequests() {
    return new Promise((resolve) => {
      console.log('🔍 Setting up Zomato API interception as fallback...');
      
      const orders = [];
      const originalFetch = window.fetch;
      
      window.fetch = async function(...args) {
        const response = await originalFetch.apply(this, args);
        
        const url = args[0]?.toString() || '';
        if (url.includes('webroutes/user/orders') || url.includes('webapi/user')) {
          console.log('🎯 Intercepted Zomato API call:', url);
          
          try {
            const clonedResponse = response.clone();
            const data = await clonedResponse.json();
            
            if (data.sections?.SECTION_USER_ORDER_HISTORY || data.entities?.ORDER) {
              console.log('🎉 FOUND ORDER DATA in intercepted call:', url);
              const interceptedOrders = parseZomatoAPIResponse(data);
              if (interceptedOrders.length > 0) {
                orders.push(...interceptedOrders);
                console.log(`📦 Intercepted ${interceptedOrders.length} orders!`);
              }
            }
          } catch (e) {
            console.log('⚠️ Failed to parse intercepted response:', e);
          }
        }
        
        return response;
      };
      
      // Give time for interception
      setTimeout(() => {
        window.fetch = originalFetch;
        resolve(orders);
      }, 8000);
    });
  }
  
  // Helper functions
  function parseOrderItems(dishString) {
    if (!dishString) return [{ name: 'Unknown Items' }];
    
    if (typeof dishString === 'string') {
      const items = dishString.split(',').map(item => ({
        name: item.replace(/^\d+\s*x\s*/, '').trim()
      }));
      return items.length > 0 ? items : [{ name: 'Unknown Items' }];
    }
    
    return [{ name: 'Unknown Items' }];
  }
  
  function parsePrice(totalCost) {
    if (!totalCost) return 0;
    
    const priceMatch = totalCost.toString().match(/₹?(\d+(?:\.\d+)?)/);
    return priceMatch ? parseFloat(priceMatch[1]) : 0;
  }
  
  function parseOrderDate(orderDate) {
    if (!orderDate) {
      console.warn('⚠️ No order date provided, using current date');
      return new Date().toISOString();
    }

    // Handle Unix timestamp (in seconds or milliseconds)
    if (typeof orderDate === 'number') {
      const timestamp = orderDate > 9999999999 ? orderDate : orderDate * 1000;
      const parsed = new Date(timestamp);
      if (!isNaN(parsed.getTime())) {
        console.log(`✅ Parsed Unix timestamp: ${orderDate} -> ${parsed.toISOString()}`);
        return parsed.toISOString();
      }
    }

    // Handle string dates
    if (typeof orderDate === 'string') {
      // Try parsing Zomato's format: "September 11, 2025 at 01:45 PM"
      const zomatoFormat = orderDate.match(/([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2})\s+(AM|PM)/i);
      if (zomatoFormat) {
        const monthMap = {
          'January': 0, 'February': 1, 'March': 2, 'April': 3, 'May': 4, 'June': 5,
          'July': 6, 'August': 7, 'September': 8, 'October': 9, 'November': 10, 'December': 11
        };
        const [_, monthName, day, year, hour, minute, period] = zomatoFormat;
        let hours = parseInt(hour);

        // Convert to 24-hour format
        if (period.toUpperCase() === 'PM' && hours !== 12) {
          hours += 12;
        } else if (period.toUpperCase() === 'AM' && hours === 12) {
          hours = 0;
        }

        const date = new Date(
          parseInt(year),
          monthMap[monthName],
          parseInt(day),
          hours,
          parseInt(minute)
        );

        if (!isNaN(date.getTime())) {
          console.log(`✅ Parsed Zomato format: ${orderDate} -> ${date.toISOString()}`);
          return date.toISOString();
        }
      }

      // Try direct parsing
      const parsed = new Date(orderDate);
      if (!isNaN(parsed.getTime())) {
        console.log(`✅ Parsed date string: ${orderDate} -> ${parsed.toISOString()}`);
        return parsed.toISOString();
      }

      // Try common date formats used by Indian food delivery platforms
      // Format: "DD Mon YYYY" e.g., "1 Dec 2024"
      const ddMmmYyyy = orderDate.match(/(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/);
      if (ddMmmYyyy) {
        const monthMap = {
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
          'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const [_, day, month, year] = ddMmmYyyy;
        const date = new Date(parseInt(year), monthMap[month], parseInt(day));
        if (!isNaN(date.getTime())) {
          console.log(`✅ Parsed custom format: ${orderDate} -> ${date.toISOString()}`);
          return date.toISOString();
        }
      }
    }

    console.error(`❌ Failed to parse order date: ${orderDate}, using current date`);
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
      
      console.log('📊 Zomato API Summary:', summary);
      console.log('🎉 Zomato data has been saved successfully!');
      
      // Send to background script
      if (typeof chrome !== 'undefined' && chrome.runtime) {
        chrome.runtime.sendMessage({
          type: "ORDER_DETECTED",
          platform,
          payload: orders
        });
        console.log(`📤 Sent ${orders.length} Zomato orders to background script`);
      } else {
        console.error('❌ Chrome runtime not available');
      }
    } else {
      console.log('ℹ️ No orders found via Zomato API');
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