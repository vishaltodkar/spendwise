function capitalizeFirst(str) {
  if (!str) return 'Unknown';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export const normalizeOrders = (rawOrders) =>
  rawOrders.map((order) => ({
    ...order,
    // Ensure consistent field names for dashboard components
    order_time: order.date || order.order_time || order.orderedAt,
    restaurant_name: order.restaurant || order.restaurant_name || 'Unknown',
    restaurant: order.restaurant || order.restaurant_name || 'Unknown',
    total: parseFloat(order.total) || 0,
    platform: capitalizeFirst(order.platform),
    currency: order.currency || 'INR',
    status: order.status || 'delivered'
  }));
