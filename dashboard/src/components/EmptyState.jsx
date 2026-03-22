import { MonitorSmartphone, ArrowRight } from 'lucide-react';

const platforms = [
  { name: 'Zomato', url: 'https://www.zomato.com/order/history', color: '#E23744' },
  { name: 'Swiggy', url: 'https://www.swiggy.com/my-account/orders', color: '#FC8019' },
  { name: 'Blinkit', url: 'https://blinkit.com/account/orders', color: '#F7CA00' },
  { name: 'Zepto', url: 'https://www.zepto.com/account/orders', color: '#8B3DFF' }
];

const EmptyState = ({ onSync, syncing = false }) => {
  return (
    <div className="card max-w-2xl mx-auto text-center py-12">
      <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
        <MonitorSmartphone className="w-10 h-10 text-purple-400" />
      </div>

      <h2 className="text-2xl font-bold text-white mb-3">No orders found yet</h2>
      <p className="text-slate-400 mb-8 max-w-md mx-auto leading-relaxed">
        Open any of your food delivery platforms in a new tab, then click <strong className="text-white">Sync</strong> to import your order history.
      </p>

      {/* Platform links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {platforms.map(p => (
          <a
            key={p.name}
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-lg border border-white/10 text-white transition-all hover:scale-105"
          >
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
            <span className="text-sm font-medium">{p.name}</span>
          </a>
        ))}
      </div>

      {/* Steps */}
      <div className="flex items-center justify-center gap-3 mb-8 text-sm text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-300 text-xs flex items-center justify-center font-bold">1</span>
          Open platform
        </span>
        <ArrowRight className="w-4 h-4 text-slate-600" />
        <span className="flex items-center gap-1.5">
          <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-300 text-xs flex items-center justify-center font-bold">2</span>
          Click Sync
        </span>
        <ArrowRight className="w-4 h-4 text-slate-600" />
        <span className="flex items-center gap-1.5">
          <span className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-300 text-xs flex items-center justify-center font-bold">3</span>
          See your data
        </span>
      </div>

      <button
        onClick={onSync}
        disabled={syncing}
        className="px-8 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed font-semibold flex items-center gap-2 mx-auto"
      >
        {syncing ? (
          <>
            <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Syncing your orders...
          </>
        ) : (
          'Sync Orders Now'
        )}
      </button>
    </div>
  );
};

export default EmptyState;
