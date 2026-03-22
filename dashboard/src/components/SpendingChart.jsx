import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { Calendar, TrendingUp, TrendingDown } from 'lucide-react';

function getMonthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getWeekKey(d) {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d);
  monday.setDate(diff);
  return monday.toISOString().split('T')[0];
}

function formatMonthLabel(key) {
  const [y, m] = key.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[parseInt(m) - 1]} '${y.slice(2)}`;
}

function formatWeekLabel(key) {
  const d = new Date(key);
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

function formatDayLabel(key) {
  const d = new Date(key);
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

const SpendingChart = ({ orders = [] }) => {
  if (orders.length === 0) {
    return (
      <div className="card">
        <ChartHeader chartData={[]} periodTotal={0} periodAvg={0} trendUp={false} label="No data" />
        <div className="h-[300px] flex items-center justify-center text-slate-400">
          No data available
        </div>
      </div>
    );
  }

  // Find date range
  const dates = orders.map(o => new Date(o.order_time || o.date)).filter(d => !isNaN(d));
  if (dates.length === 0) {
    return (
      <div className="card">
        <ChartHeader chartData={[]} periodTotal={0} periodAvg={0} trendUp={false} label="No data" />
        <div className="h-[300px] flex items-center justify-center text-slate-400">
          No valid dates found
        </div>
      </div>
    );
  }

  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  const spanDays = Math.ceil((maxDate - minDate) / (1000 * 60 * 60 * 24));

  // Pick aggregation mode
  let mode, buckets, formatLabel;
  if (spanDays > 365) {
    mode = 'monthly';
    buckets = buildMonthlyBuckets(orders, minDate, maxDate);
    formatLabel = formatMonthLabel;
  } else if (spanDays > 90) {
    mode = 'weekly';
    buckets = buildWeeklyBuckets(orders, minDate, maxDate);
    formatLabel = formatWeekLabel;
  } else {
    mode = 'daily';
    buckets = buildDailyBuckets(orders, minDate, maxDate);
    formatLabel = formatDayLabel;
  }

  const chartData = Object.entries(buckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, data]) => ({
      key,
      label: formatLabel(key),
      amount: Math.round(data.amount),
      orders: data.count
    }));

  // Summary
  const periodTotal = chartData.reduce((s, d) => s + d.amount, 0);
  const activeBuckets = chartData.filter(d => d.amount > 0);
  const periodAvg = activeBuckets.length > 0 ? Math.round(periodTotal / activeBuckets.length) : 0;

  // Trend
  const mid = Math.floor(chartData.length / 2);
  const firstHalf = chartData.slice(0, mid).reduce((s, d) => s + d.amount, 0);
  const secondHalf = chartData.slice(mid).reduce((s, d) => s + d.amount, 0);
  const trendUp = secondHalf > firstHalf;

  const modeLabels = { monthly: 'months', weekly: 'weeks', daily: 'days' };
  const subtitle = `${chartData.length} ${modeLabels[mode]}`;
  const avgLabel = mode === 'daily' ? 'Avg/day' : mode === 'weekly' ? 'Avg/week' : 'Avg/month';

  const tickInterval = Math.max(0, Math.floor(chartData.length / 8) - 1);

  return (
    <div className="card">
      <ChartHeader
        chartData={chartData}
        periodTotal={periodTotal}
        periodAvg={periodAvg}
        trendUp={trendUp}
        label={subtitle}
        avgLabel={avgLabel}
      />

      <ResponsiveContainer width="100%" height={300}>
        {mode === 'daily' ? (
          // Area chart for daily — smooth continuous look
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="spendingGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.35} />
                <stop offset="50%" stopColor="#8b5cf6" stopOpacity={0.1} />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="label" stroke="#64748b"
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false} interval={tickInterval}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickFormatter={formatYAxis}
              axisLine={false} tickLine={false} width={55}
            />
            <Tooltip content={<ChartTooltip mode={mode} />} cursor={{ stroke: 'rgba(139,92,246,0.3)', strokeWidth: 1 }} />
            <Area
              type="monotone" dataKey="amount"
              stroke="#8b5cf6" strokeWidth={2.5}
              fill="url(#spendingGradient)" dot={false}
              activeDot={{ r: 5, fill: '#8b5cf6', stroke: '#c4b5fd', strokeWidth: 2 }}
            />
          </AreaChart>
        ) : (
          // Bar chart for weekly/monthly — each period is a distinct bar
          <BarChart data={chartData}>
            <defs>
              <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity={1} />
                <stop offset="100%" stopColor="#7c3aed" stopOpacity={1} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="label" stroke="#64748b"
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false} interval={tickInterval}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickFormatter={formatYAxis}
              axisLine={false} tickLine={false} width={55}
            />
            <Tooltip content={<ChartTooltip mode={mode} />} cursor={{ fill: 'rgba(139,92,246,0.08)' }} />
            <Bar
              dataKey="amount"
              fill="url(#barGradient)"
              radius={[4, 4, 0, 0]}
              maxBarSize={mode === 'monthly' ? 40 : 24}
            />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};

// --- Helpers ---

function formatYAxis(v) {
  if (v >= 1000) return `\u20B9${(v / 1000).toFixed(1)}k`;
  return `\u20B9${v}`;
}

// --- Bucket builders ---

function buildDailyBuckets(orders, minDate, maxDate) {
  const buckets = {};
  const d = new Date(minDate);
  d.setHours(0, 0, 0, 0);
  const end = new Date(maxDate);
  end.setHours(0, 0, 0, 0);
  while (d <= end) {
    buckets[d.toISOString().split('T')[0]] = { amount: 0, count: 0 };
    d.setDate(d.getDate() + 1);
  }
  orders.forEach(order => {
    const od = new Date(order.order_time || order.date);
    const key = od.toISOString().split('T')[0];
    if (buckets[key]) {
      buckets[key].amount += order.total || 0;
      buckets[key].count += 1;
    }
  });
  return buckets;
}

function buildWeeklyBuckets(orders, minDate, maxDate) {
  const buckets = {};
  const d = new Date(minDate);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  d.setHours(0, 0, 0, 0);
  const end = new Date(maxDate);
  while (d <= end) {
    buckets[d.toISOString().split('T')[0]] = { amount: 0, count: 0 };
    d.setDate(d.getDate() + 7);
  }
  orders.forEach(order => {
    const od = new Date(order.order_time || order.date);
    const key = getWeekKey(od);
    if (!buckets[key]) buckets[key] = { amount: 0, count: 0 };
    buckets[key].amount += order.total || 0;
    buckets[key].count += 1;
  });
  return buckets;
}

function buildMonthlyBuckets(orders, minDate, maxDate) {
  const buckets = {};
  const d = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const end = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  while (d <= end) {
    buckets[getMonthKey(d)] = { amount: 0, count: 0 };
    d.setMonth(d.getMonth() + 1);
  }
  orders.forEach(order => {
    const od = new Date(order.order_time || order.date);
    const key = getMonthKey(od);
    if (!buckets[key]) buckets[key] = { amount: 0, count: 0 };
    buckets[key].amount += order.total || 0;
    buckets[key].count += 1;
  });
  return buckets;
}

// --- Sub-components ---

function ChartHeader({ chartData, periodTotal, periodAvg, trendUp, label, avgLabel = 'Avg' }) {
  return (
    <div className="flex items-center justify-between mb-6">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-purple-500">
          <Calendar className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-white">Spending Trends</h3>
          <p className="text-slate-400 text-sm">{label}</p>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-slate-500">Total</p>
            <p className="text-sm font-bold text-white">{'\u20B9'}{periodTotal.toLocaleString('en-IN')}</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-right">
            <p className="text-xs text-slate-500">{avgLabel}</p>
            <p className="text-sm font-bold text-white">{'\u20B9'}{periodAvg.toLocaleString('en-IN')}</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
            trendUp ? 'bg-red-500/15 text-red-400' : 'bg-green-500/15 text-green-400'
          }`}>
            {trendUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {trendUp ? 'Rising' : 'Falling'}
          </div>
        </div>
      )}
    </div>
  );
}

function ChartTooltip({ active, payload, mode }) {
  if (active && payload && payload.length) {
    const d = payload[0].payload;
    const periodWord = mode === 'monthly' ? 'this month' : mode === 'weekly' ? 'this week' : 'today';
    return (
      <div className="bg-slate-800/95 backdrop-blur border border-white/20 rounded-xl p-3 shadow-2xl">
        <p className="text-slate-400 text-xs font-medium">{d.label}</p>
        <p className="text-white font-bold text-lg mt-0.5">
          {'\u20B9'}{payload[0].value.toLocaleString('en-IN')}
        </p>
        <p className="text-slate-500 text-xs">
          {d.orders} order{d.orders !== 1 ? 's' : ''} {periodWord}
        </p>
      </div>
    );
  }
  return null;
}

export default SpendingChart;
