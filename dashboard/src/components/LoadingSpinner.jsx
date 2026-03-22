import { Loader2 } from 'lucide-react';

const LoadingSpinner = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="w-12 h-12 text-purple-400 animate-spin mx-auto mb-4" />
        <p className="text-white text-lg font-semibold">Loading your data...</p>
        <p className="text-slate-400 text-sm mt-2">This won't take long</p>
      </div>
    </div>
  );
};

export default LoadingSpinner;
