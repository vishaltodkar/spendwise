import { Store, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../utils/formatters.js';

const TopRestaurants = ({ orders = [] }) => {
  // Calculate spending by restaurant
  const restaurantData = orders.reduce((acc, order) => {
    const restaurant = order.restaurant || order.restaurant_name || 'Unknown';
    if (!acc[restaurant]) {
      acc[restaurant] = {
        name: restaurant,
        totalSpent: 0,
        orderCount: 0,
        platform: order.platform
      };
    }
    acc[restaurant].totalSpent += order.total || 0;
    acc[restaurant].orderCount += 1;
    return acc;
  }, {});

  // Convert to array and sort by total spent
  const topRestaurants = Object.values(restaurantData)
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 10); // Top 10

  // Platform colors for badges
  const platformColors = {
    'Zomato': 'bg-red-500/20 text-red-300 border-red-500/30',
    'Swiggy': 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    'Blinkit': 'bg-green-500/20 text-green-300 border-green-500/30',
    'Zepto': 'bg-purple-500/20 text-purple-300 border-purple-500/30'
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-gradient-to-br from-green-500 to-emerald-500">
          <Store className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-white">Top Restaurants</h3>
          <p className="text-slate-400 text-sm">Most ordered from</p>
        </div>
      </div>

      {topRestaurants.length > 0 ? (
        <div className="space-y-3">
          {topRestaurants.map((restaurant, index) => (
            <div
              key={index}
              className="flex items-center gap-4 p-4 bg-white/5 rounded-lg border border-white/10 hover:bg-white/10 transition-colors"
            >
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white font-bold">
                {index + 1}
              </div>
              
              <div className="flex-1 min-w-0">
                <h4 className="text-white font-semibold truncate" title={restaurant.name}>{restaurant.name}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-slate-400 text-sm">{restaurant.orderCount} orders</span>
                  <span className="text-slate-500">•</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${platformColors[restaurant.platform] || 'bg-slate-500/20 text-slate-300 border-slate-500/30'}`}>
                    {restaurant.platform}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-white font-bold text-lg">{formatCurrency(Math.round(restaurant.totalSpent))}</div>
                <div className="text-slate-400 text-xs">{formatCurrency(Math.round(restaurant.totalSpent / restaurant.orderCount))} avg</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-12 flex items-center justify-center text-slate-400">
          No restaurant data available
        </div>
      )}
    </div>
  );
};

export default TopRestaurants;
