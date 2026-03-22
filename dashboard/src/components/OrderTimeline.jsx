import { Clock, Package, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, useEffect } from 'react';
import { formatCurrency } from '../utils/formatters.js';

const OrderTimeline = ({ orders = [] }) => {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  // Reset page when orders change (e.g., filters applied)
  useEffect(() => {
    setPage(0);
  }, [orders]);

  // Sort orders by date (most recent first)
  const sortedOrders = [...orders]
    .sort((a, b) => new Date(b.order_time || b.date) - new Date(a.order_time || a.date));

  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const pagedOrders = sortedOrders.slice(page * pageSize, (page + 1) * pageSize);

  // Platform colors
  const platformColors = {
    'Zomato': 'from-red-500 to-red-600',
    'Swiggy': 'from-orange-500 to-orange-600',
    'Blinkit': 'from-green-500 to-green-600',
    'Zepto': 'from-purple-500 to-purple-600'
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const day = date.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return `${day} ${month} ${year}`;
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    let hours = date.getHours();
    const minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'pm' : 'am';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const minutesStr = minutes < 10 ? '0' + minutes : minutes;
    return `${hours}:${minutesStr} ${ampm}`;
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-500">
          <Clock className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-bold text-white">Recent Orders</h3>
          <p className="text-slate-400 text-sm">{sortedOrders.length} orders total</p>
        </div>
        <select
          value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
          className="px-2 py-1 bg-white/5 border border-white/10 rounded-lg text-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        >
          <option value={10}>10 per page</option>
          <option value={20}>20 per page</option>
          <option value={50}>50 per page</option>
        </select>
      </div>

      {pagedOrders.length > 0 ? (
        <>
          <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            {pagedOrders.map((order, index) => (
              <div
                key={`${order.platform}-${order.orderId}-${index}`}
                className="relative flex gap-4 pb-4 border-b border-white/10 last:border-0"
              >
                {/* Timeline dot */}
                <div className="flex flex-col items-center">
                  <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${platformColors[order.platform] || 'from-slate-500 to-slate-600'} flex items-center justify-center flex-shrink-0`}>
                    <Package className="w-5 h-5 text-white" />
                  </div>
                  {index < pagedOrders.length - 1 && (
                    <div className="w-0.5 h-full bg-white/10 mt-2" />
                  )}
                </div>

                {/* Order details */}
                <div className="flex-1 pt-1">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <h4 className="text-white font-semibold truncate" title={order.restaurant || order.restaurant_name || 'Unknown Restaurant'}>
                        {order.restaurant || order.restaurant_name || 'Unknown Restaurant'}
                      </h4>
                      <div className="flex items-center gap-2 mt-1 text-sm text-slate-400">
                        <span>{formatDate(order.order_time || order.date)}</span>
                        <span>•</span>
                        <span>{formatTime(order.order_time || order.date)}</span>
                        <span>•</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                          {order.platform}
                        </span>
                      </div>
                      {order.items && order.items.length > 0 && (
                        <p className="text-slate-500 text-xs mt-2 truncate">
                          {order.items.slice(0, 3).map(item => item.name || item).join(', ')}
                          {order.items.length > 3 && ` +${order.items.length - 3} more`}
                        </p>
                      )}
                    </div>

                    <div className="text-right flex-shrink-0">
                      <div className="text-white font-bold text-lg">{formatCurrency(Math.round(order.total || 0))}</div>
                      {order.status && (
                        <span className="text-xs text-green-400">{order.status}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0}
                className="flex items-center gap-1 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-sm transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <span className="text-slate-400 text-sm">
                Page {page + 1} of {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="flex items-center gap-1 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg text-sm transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-12 flex flex-col items-center justify-center text-slate-400">
          <Package className="w-12 h-12 mb-3 opacity-30" />
          <p>No orders match your filters</p>
          <p className="text-sm text-slate-500 mt-1">Try adjusting your search or date range</p>
        </div>
      )}
    </div>
  );
};

export default OrderTimeline;
