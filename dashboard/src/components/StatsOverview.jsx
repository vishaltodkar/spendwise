import { TrendingUp, TrendingDown, ShoppingBag, DollarSign, Utensils, Minus } from 'lucide-react';
import { useAnalytics } from '../hooks/useAnalytics.js';
import { formatCurrency } from '../utils/formatters.js';

const StatsOverview = ({ orders = [] }) => {
  const {
    orderCount,
    totalSpend,
    avgOrder,
    uniqueRestaurants,
    orderChange,
    spentChange,
    avgChange
  } = useAnalytics(orders);

  function changeLabel(value) {
    if (value === 0) return 'No change';
    const sign = value > 0 ? '+' : '';
    return `${sign}${value}% vs last month`;
  }

  function ChangeIcon({ value }) {
    if (value > 0) return <TrendingUp className="w-3 h-3" />;
    if (value < 0) return <TrendingDown className="w-3 h-3" />;
    return <Minus className="w-3 h-3" />;
  }

  function changeColor(value, invertGood = false) {
    if (value === 0) return 'text-slate-500';
    if (invertGood) {
      return value > 0 ? 'text-red-400' : 'text-green-400';
    }
    return value > 0 ? 'text-green-400' : 'text-red-400';
  }

  const stats = [
    {
      title: 'Total Orders',
      value: orderCount,
      icon: ShoppingBag,
      color: 'from-blue-500 to-cyan-500',
      change: changeLabel(orderChange),
      changeValue: orderChange,
      invertGood: false
    },
    {
      title: 'Total Spent',
      value: formatCurrency(totalSpend),
      icon: DollarSign,
      color: 'from-purple-500 to-pink-500',
      change: changeLabel(spentChange),
      changeValue: spentChange,
      invertGood: true
    },
    {
      title: 'Average Order',
      value: formatCurrency(Math.round(avgOrder)),
      icon: TrendingUp,
      color: 'from-orange-500 to-red-500',
      change: changeLabel(avgChange),
      changeValue: avgChange,
      invertGood: true
    },
    {
      title: 'Restaurants',
      value: uniqueRestaurants,
      icon: Utensils,
      color: 'from-green-500 to-emerald-500',
      change: `${uniqueRestaurants} unique places`,
      changeValue: 0,
      invertGood: false
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <div key={index} className="card group hover:scale-105 transition-transform duration-200">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-slate-400 text-sm font-medium">{stat.title}</p>
                <h3 className="text-3xl font-bold text-white mt-2">{stat.value}</h3>
                <div className={`flex items-center gap-1 mt-2 text-xs ${changeColor(stat.changeValue, stat.invertGood)}`}>
                  <ChangeIcon value={stat.changeValue} />
                  <span>{stat.change}</span>
                </div>
              </div>
              <div className={`p-3 rounded-lg bg-gradient-to-br ${stat.color} bg-opacity-20`}>
                <Icon className="w-6 h-6 text-white" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default StatsOverview;
