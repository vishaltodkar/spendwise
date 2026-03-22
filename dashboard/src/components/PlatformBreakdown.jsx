import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import { formatCurrency } from '../utils/formatters.js';

const PlatformBreakdown = ({ orders = [] }) => {
  // Calculate spending and order count by platform
  const platformData = orders.reduce((acc, order) => {
    const platform = (order.platform || 'Unknown').toLowerCase();
    if (!acc[platform]) {
      acc[platform] = { spent: 0, count: 0 };
    }
    acc[platform].spent += order.total || 0;
    acc[platform].count += 1;
    return acc;
  }, {});

  const chartData = Object.entries(platformData)
    .map(([name, data]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      nameLower: name,
      value: Math.round(data.spent),
      count: data.count
    }))
    .sort((a, b) => b.value - a.value);

  const grandTotal = chartData.reduce((sum, item) => sum + item.value, 0);
  const totalOrders = chartData.reduce((sum, item) => sum + item.count, 0);

  const COLORS = {
    'zomato': '#E23744',
    'swiggy': '#FC8019',
    'blinkit': '#F7CA00',
    'zepto': '#8B3DFF',
    'unknown': '#94a3b8'
  };

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const percentage = grandTotal > 0 ? ((item.value / grandTotal) * 100).toFixed(1) : 0;
      return (
        <div className="bg-slate-800/95 backdrop-blur border border-white/20 rounded-xl p-3 shadow-2xl">
          <p className="text-slate-300 text-sm font-medium">{item.name}</p>
          <p className="text-white font-bold text-lg">{formatCurrency(item.value)}</p>
          <div className="flex items-center gap-3 mt-1">
            <span className="text-slate-400 text-xs">{percentage}%</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400 text-xs">{item.count} orders</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-gradient-to-br from-orange-500 to-pink-500">
          <PieIcon className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-white">Platform Breakdown</h3>
          <p className="text-slate-400 text-sm">Spending by platform</p>
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="relative">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={68}
                outerRadius={105}
                paddingAngle={3}
                dataKey="value"
                strokeWidth={0}
              >
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={COLORS[entry.nameLower] || COLORS.unknown}
                  />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>

          {/* Center label inside donut */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ marginBottom: 0 }}>
            <div className="text-center">
              <p className="text-2xl font-bold text-white">{'\u20B9'}{grandTotal >= 1000 ? (grandTotal / 1000).toFixed(1) + 'k' : grandTotal}</p>
              <p className="text-xs text-slate-400">{totalOrders} orders</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="h-[260px] flex flex-col items-center justify-center text-slate-400">
          <PieIcon className="w-12 h-12 mb-3 opacity-30" />
          <p>No platform data for this period</p>
          <p className="text-sm text-slate-500 mt-1">Try selecting a different date range</p>
        </div>
      )}

      {/* Legend with order counts and percentage bars */}
      {chartData.length > 0 && (
        <div className="mt-4 space-y-3">
          {chartData.map((item) => {
            const pct = grandTotal > 0 ? (item.value / grandTotal) * 100 : 0;
            return (
              <div key={item.name} className="group">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: COLORS[item.nameLower] || COLORS.unknown }}
                    />
                    <span className="text-slate-300 text-sm font-medium">{item.name}</span>
                    <span className="text-slate-600 text-xs">({item.count})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 text-xs">{pct.toFixed(0)}%</span>
                    <span className="text-white text-sm font-semibold">{formatCurrency(item.value)}</span>
                  </div>
                </div>
                {/* Percentage bar */}
                <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: COLORS[item.nameLower] || COLORS.unknown
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PlatformBreakdown;
