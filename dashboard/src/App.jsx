import { useState, useEffect, useMemo, useRef } from 'react';
import { useExtensionData } from './hooks/useExtensionData.js';
import { normalizeOrders } from './services/dataProcessor.js';
import { exportAndDownloadCSV, exportAndDownloadJSON } from './services/exportService.js';
import { triggerSync } from './services/extensionBridge.js';
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import StatsOverview from "./components/StatsOverview.jsx";
import SpendingChart from "./components/SpendingChart.jsx";
import TopRestaurants from "./components/TopRestaurants.jsx";
import PlatformBreakdown from "./components/PlatformBreakdown.jsx";
import OrderTimeline from "./components/OrderTimeline.jsx";
import { DashboardSkeleton } from "./components/SkeletonLoader.jsx";
import EmptyState from "./components/EmptyState.jsx";
import FilterBar from "./components/FilterBar.jsx";
import BudgetManager from "./components/BudgetManager.jsx";
import InsightsCard from "./components/InsightsCard.jsx";
import { useTheme } from "./contexts/ThemeContext.jsx";
import Onboarding from "./components/Onboarding.jsx";

function App() {
  const { orders: rawOrders, loading, error, refresh } = useExtensionData();
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportRef = useRef(null);
  const { theme, toggleTheme } = useTheme();
  const [showOnboarding, setShowOnboarding] = useState(() => {
    return !localStorage.getItem('onboardingComplete');
  });

  // Normalize orders for dashboard components (memoized to prevent re-render cascades)
  const orders = useMemo(() => normalizeOrders(rawOrders), [rawOrders]);

  useEffect(() => {
    setFilteredOrders(orders);
  }, [orders]);

  // Close export menu on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleFilterChange = (filtered) => {
    setFilteredOrders(filtered);
  };

  const handleSync = async () => {
    setSyncing(true);
    setToast(null);
    try {
      await triggerSync();
      setToast({ type: 'success', message: 'Sync triggered! Orders will update automatically.' });
    } catch {
      setToast({ type: 'error', message: 'Sync failed. Make sure platform tabs are open.' });
    } finally {
      setSyncing(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  if (showOnboarding) {
    return <Onboarding onComplete={() => {
      localStorage.setItem('onboardingComplete', 'true');
      setShowOnboarding(false);
    }} />;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <div className="card max-w-md text-center">
          <div className="text-4xl mb-4">&#9888;</div>
          <h2 className="text-xl font-bold text-white mb-2">Failed to load orders</h2>
          <p className="text-slate-400 mb-6 text-sm">{error}</p>
          <button
            onClick={refresh}
            className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-all duration-200"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        {/* Toast notification */}
        {toast && (
          <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-xl border backdrop-blur-lg transition-all duration-300 ${
            toast.type === 'success'
              ? 'bg-green-900/80 border-green-500/30 text-green-200'
              : 'bg-red-900/80 border-red-500/30 text-red-200'
          }`}>
            {toast.message}
          </div>
        )}

        {/* Sync progress bar */}
        {syncing && (
          <div className="fixed top-0 left-0 right-0 z-50">
            <div className="h-1 bg-purple-900/50">
              <div className="h-full bg-gradient-to-r from-purple-500 via-pink-500 to-purple-500 animate-progress rounded-full" />
            </div>
          </div>
        )}

        {/* Header */}
        <header className="bg-white/5 backdrop-blur-lg border-b border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white">Spendwise</h1>
                <p className="text-slate-300 mt-1">Track and analyze your spending across platforms</p>
              </div>
              <div className="flex items-center gap-3">
                {/* Theme toggle */}
                <button
                  onClick={toggleTheme}
                  className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all duration-200 border border-white/10"
                  title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {theme === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19'}
                </button>

                {/* Export dropdown */}
                <div className="relative" ref={exportRef}>
                  <button
                    onClick={() => setShowExportMenu(!showExportMenu)}
                    className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all duration-200 border border-white/10"
                  >
                    Export Data
                  </button>
                  {showExportMenu && (
                    <div className="absolute right-0 mt-2 w-44 bg-slate-800 border border-white/10 rounded-lg shadow-xl overflow-hidden z-50">
                      <button
                        onClick={() => { exportAndDownloadCSV(filteredOrders); setShowExportMenu(false); }}
                        className="w-full px-4 py-2.5 text-left text-sm text-white hover:bg-white/10 transition-colors"
                      >
                        Export as CSV
                      </button>
                      <button
                        onClick={() => { exportAndDownloadJSON(filteredOrders); setShowExportMenu(false); }}
                        className="w-full px-4 py-2.5 text-left text-sm text-white hover:bg-white/10 transition-colors"
                      >
                        Export as JSON
                      </button>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleSync}
                  disabled={syncing}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {syncing && (
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  )}
                  {syncing ? 'Syncing...' : 'Sync Orders'}
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
          {/* Show skeleton while loading */}
          {loading ? (
            <DashboardSkeleton />
          ) : orders.length === 0 ? (
            /* Show empty state when no orders */
            <EmptyState onSync={handleSync} syncing={syncing} />
          ) : (
            <>
              {/* Filter Bar */}
              <FilterBar orders={orders} onFilterChange={handleFilterChange} />

              {/* Stats and showing count */}
              <div className="flex items-center justify-between px-2">
                <p className="text-slate-400 text-sm">
                  Showing <span className="text-white font-semibold">{filteredOrders.length}</span> of{' '}
                  <span className="text-white font-semibold">{orders.length}</span> orders
                </p>
              </div>

              <StatsOverview orders={filteredOrders} />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SpendingChart orders={filteredOrders} />
                <PlatformBreakdown orders={filteredOrders} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <BudgetManager orders={filteredOrders} />
                <InsightsCard orders={filteredOrders} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <TopRestaurants orders={filteredOrders} />
                <OrderTimeline orders={filteredOrders} />
              </div>
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="mt-12 py-8 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-green-900/30 border border-green-500/20 rounded-lg">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill="#48BB78" stroke="#38A169" strokeWidth="1.5"/>
                  <path d="M9 12l2 2 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span className="text-green-300 text-sm font-medium">100% Local — Your data never leaves your device</span>
              </div>
              <div className="flex items-center gap-4 text-sm text-slate-400">
                <span>Spendwise v3.1</span>
                <span className="text-slate-600">|</span>
                <a href="mailto:vishaltodkar07@gmail.com" className="hover:text-white transition-colors">Feedback</a>
                <span className="text-slate-600">|</span>
                <a href="privacy.html" target="_blank" className="hover:text-white transition-colors">Privacy Policy</a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}

export default App;
