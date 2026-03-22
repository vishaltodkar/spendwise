import { Filter, Calendar, Package, Search, X } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';

const FilterBar = ({ orders = [], onFilterChange }) => {
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const searchTimeout = useRef(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const platforms = [
    { value: 'all', label: 'All Platforms', color: '#94a3b8' },
    { value: 'zomato', label: 'Zomato', color: '#E23744' },
    { value: 'swiggy', label: 'Swiggy', color: '#FC8019' },
    { value: 'blinkit', label: 'Blinkit', color: '#F7CA00' },
    { value: 'zepto', label: 'Zepto', color: '#8B3DFF' }
  ];

  // Debounce search input
  useEffect(() => {
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(searchTimeout.current);
  }, [searchQuery]);

  // Apply filters
  useEffect(() => {
    const filtered = orders.filter(order => {
      const orderDate = new Date(order.order_time || order.date);
      const orderPlatform = (order.platform || '').toLowerCase();

      // Platform filter
      if (selectedPlatform !== 'all' && orderPlatform !== selectedPlatform) {
        return false;
      }

      // Date range filter
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        if (orderDate < start) return false;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        if (orderDate > end) return false;
      }

      // Search filter
      if (debouncedSearch) {
        const query = debouncedSearch.toLowerCase();
        const restaurant = (order.restaurant || order.restaurant_name || '').toLowerCase();
        const items = (order.items || []).map(i => (i.name || '').toLowerCase()).join(' ');
        const orderId = (order.orderId || '').toLowerCase();
        if (!restaurant.includes(query) && !items.includes(query) && !orderId.includes(query)) {
          return false;
        }
      }

      return true;
    });

    onFilterChange(filtered);
  }, [selectedPlatform, startDate, endDate, debouncedSearch, orders]);

  // Quick date presets
  const applyPreset = (preset) => {
    const now = new Date();
    let start = '';
    const end = now.toISOString().split('T')[0];

    switch (preset) {
      case 'this-month': {
        const s = new Date(now.getFullYear(), now.getMonth(), 1);
        start = s.toISOString().split('T')[0];
        break;
      }
      case 'last-30': {
        const s = new Date(now);
        s.setDate(s.getDate() - 30);
        start = s.toISOString().split('T')[0];
        break;
      }
      case 'last-3-months': {
        const s = new Date(now);
        s.setMonth(s.getMonth() - 3);
        start = s.toISOString().split('T')[0];
        break;
      }
      case 'this-year': {
        const s = new Date(now.getFullYear(), 0, 1);
        start = s.toISOString().split('T')[0];
        break;
      }
      case 'all':
        start = '';
        setStartDate('');
        setEndDate('');
        return;
    }

    setStartDate(start);
    setEndDate(end);
  };

  const clearFilters = () => {
    setSelectedPlatform('all');
    setStartDate('');
    setEndDate('');
    setSearchQuery('');
    setDebouncedSearch('');
  };

  const activeFiltersCount = [
    selectedPlatform !== 'all',
    startDate !== '',
    endDate !== '',
    debouncedSearch !== ''
  ].filter(Boolean).length;

  const presets = [
    { key: 'this-month', label: 'This Month' },
    { key: 'last-30', label: 'Last 30 Days' },
    { key: 'last-3-months', label: 'Last 3 Months' },
    { key: 'this-year', label: 'This Year' },
    { key: 'all', label: 'All Time' }
  ];

  return (
    <div className="card mb-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-purple-500">
          <Filter className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-bold text-white">Filters</h3>
          <p className="text-slate-400 text-sm">
            {activeFiltersCount > 0 ? `${activeFiltersCount} filter${activeFiltersCount > 1 ? 's' : ''} active` : 'No filters applied'}
          </p>
        </div>
        {activeFiltersCount > 0 && (
          <button
            onClick={clearFilters}
            className="px-4 py-2 text-sm bg-white/5 hover:bg-white/10 text-white rounded-lg transition-all duration-200 border border-white/10"
          >
            Clear All
          </button>
        )}
      </div>

      <div className="space-y-4">
        {/* Search */}
        <div>
          <label className="flex items-center gap-2 text-sm text-slate-300 mb-2">
            <Search className="w-4 h-4" />
            Search
          </label>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by restaurant, item, or order ID..."
              className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
            {searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setDebouncedSearch(''); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Platform Filter */}
          <div>
            <label className="flex items-center gap-2 text-sm text-slate-300 mb-2">
              <Package className="w-4 h-4" />
              Platform
            </label>
            <div className="grid grid-cols-2 gap-2">
              {platforms.map((platform) => (
                <button
                  key={platform.value}
                  onClick={() => setSelectedPlatform(platform.value)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    selectedPlatform === platform.value
                      ? 'bg-white/20 text-white border-2 border-white/30'
                      : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                  }`}
                  style={{
                    borderLeftColor: selectedPlatform === platform.value ? platform.color : undefined,
                    borderLeftWidth: selectedPlatform === platform.value ? '4px' : undefined
                  }}
                >
                  {platform.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div className="md:col-span-2">
            <label className="flex items-center gap-2 text-sm text-slate-300 mb-2">
              <Calendar className="w-4 h-4" />
              Date Range
            </label>

            {/* Quick presets */}
            <div className="flex flex-wrap gap-2 mb-3">
              {presets.map((preset) => {
                const isActive = preset.key === 'all'
                  ? (!startDate && !endDate)
                  : false;
                return (
                  <button
                    key={preset.key}
                    onClick={() => applyPreset(preset.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                      isActive
                        ? 'bg-purple-600 text-white'
                        : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom date inputs */}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent [color-scheme:dark]"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent [color-scheme:dark]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FilterBar;
