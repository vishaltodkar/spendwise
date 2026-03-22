import { formatCurrency } from '../utils/formatters.js';

export function generateInsights(orders) {
  if (!orders || orders.length === 0) return [];

  const insights = [];
  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const thisMonth = orders.filter(o => new Date(o.order_time || o.date) >= thisMonthStart);
  const lastMonth = orders.filter(o => {
    const d = new Date(o.order_time || o.date);
    return d >= lastMonthStart && d < thisMonthStart;
  });

  // 1. Month-over-month spending change
  const thisSpend = thisMonth.reduce((s, o) => s + (o.total || 0), 0);
  const lastSpend = lastMonth.reduce((s, o) => s + (o.total || 0), 0);
  if (lastSpend > 0 && thisSpend > 0) {
    const change = Math.round(((thisSpend - lastSpend) / lastSpend) * 100);
    if (change > 0) {
      insights.push({ icon: '📈', text: `You spent ${change}% more this month than last month`, type: 'warning' });
    } else if (change < 0) {
      insights.push({ icon: '📉', text: `You spent ${Math.abs(change)}% less this month — nice saving!`, type: 'success' });
    }
  }

  // 2. Most expensive day of the week
  const dayTotals = [0, 0, 0, 0, 0, 0, 0]; // Sun-Sat
  const dayCounts = [0, 0, 0, 0, 0, 0, 0];
  orders.forEach(o => {
    const day = new Date(o.order_time || o.date).getDay();
    dayTotals[day] += o.total || 0;
    dayCounts[day]++;
  });
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const maxDayIdx = dayTotals.indexOf(Math.max(...dayTotals));
  if (dayTotals[maxDayIdx] > 0) {
    insights.push({
      icon: '📅',
      text: `${dayNames[maxDayIdx]} is your most expensive day (${formatCurrency(Math.round(dayTotals[maxDayIdx]))} total, ${dayCounts[maxDayIdx]} orders)`,
      type: 'info'
    });
  }

  // 3. Ordering frequency trend
  if (thisMonth.length > 0 && lastMonth.length > 0) {
    const thisWeekly = thisMonth.length / Math.max(1, Math.ceil((now - thisMonthStart) / (7 * 86400000)));
    const daysInLastMonth = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const lastWeekly = lastMonth.length / (daysInLastMonth / 7);
    if (thisWeekly > lastWeekly * 1.2) {
      insights.push({ icon: '🔄', text: `You're ordering ~${thisWeekly.toFixed(1)}x/week, up from ${lastWeekly.toFixed(1)}x last month`, type: 'warning' });
    } else if (thisWeekly < lastWeekly * 0.8) {
      insights.push({ icon: '🔄', text: `You're ordering less frequently: ~${thisWeekly.toFixed(1)}x/week vs ${lastWeekly.toFixed(1)}x last month`, type: 'success' });
    }
  }

  // 4. Biggest single order
  if (orders.length > 0) {
    const biggest = orders.reduce((max, o) => (o.total || 0) > (max.total || 0) ? o : max, orders[0]);
    if (biggest.total > 0) {
      insights.push({
        icon: '💰',
        text: `Biggest order: ${formatCurrency(Math.round(biggest.total))} from ${biggest.restaurant || biggest.restaurant_name || 'Unknown'}`,
        type: 'info'
      });
    }
  }

  // 5. Total delivery fees this month
  const thisMonthFees = thisMonth.reduce((s, o) => s + (o.deliveryFee || 0), 0);
  if (thisMonthFees > 0) {
    insights.push({
      icon: '🛵',
      text: `You've paid ${formatCurrency(Math.round(thisMonthFees))} in delivery fees this month`,
      type: 'info'
    });
  }

  // 6. Favorite restaurant
  const restCounts = {};
  thisMonth.forEach(o => {
    const name = o.restaurant || o.restaurant_name || 'Unknown';
    restCounts[name] = (restCounts[name] || 0) + 1;
  });
  const topRest = Object.entries(restCounts).sort((a, b) => b[1] - a[1])[0];
  if (topRest && topRest[1] >= 3) {
    insights.push({
      icon: '⭐',
      text: `${topRest[0]} is your go-to this month (${topRest[1]} orders)`,
      type: 'info'
    });
  }

  return insights.slice(0, 5); // Max 5 insights
}
