import { useMemo } from "react";

function pctChange(current, previous) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

export const useAnalytics = (orders) =>
  useMemo(() => {
    const totalSpend = orders.reduce((sum, order) => sum + (order.total || 0), 0);
    const orderCount = orders.length;
    const avgOrder = orderCount > 0 ? totalSpend / orderCount : 0;
    const uniqueRestaurants = new Set(orders.map(o => o.restaurant || o.restaurant_name)).size;

    const byPlatform = orders.reduce((acc, order) => {
      const p = order.platform || 'Unknown';
      if (!acc[p]) acc[p] = { count: 0, total: 0 };
      acc[p].count++;
      acc[p].total += order.total || 0;
      return acc;
    }, {});

    // Month-over-month calculations
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const thisMonthOrders = orders.filter(o => {
      const d = new Date(o.order_time || o.date);
      return d >= thisMonthStart;
    });
    const lastMonthOrders = orders.filter(o => {
      const d = new Date(o.order_time || o.date);
      return d >= lastMonthStart && d < thisMonthStart;
    });

    const thisMonthSpent = thisMonthOrders.reduce((s, o) => s + (o.total || 0), 0);
    const lastMonthSpent = lastMonthOrders.reduce((s, o) => s + (o.total || 0), 0);

    const thisMonthAvg = thisMonthOrders.length > 0 ? thisMonthSpent / thisMonthOrders.length : 0;
    const lastMonthAvg = lastMonthOrders.length > 0 ? lastMonthSpent / lastMonthOrders.length : 0;

    const orderChange = pctChange(thisMonthOrders.length, lastMonthOrders.length);
    const spentChange = pctChange(thisMonthSpent, lastMonthSpent);
    const avgChange = pctChange(thisMonthAvg, lastMonthAvg);

    return {
      totalSpend,
      orderCount,
      avgOrder,
      uniqueRestaurants,
      byPlatform,
      orderChange,
      spentChange,
      avgChange
    };
  }, [orders]);
