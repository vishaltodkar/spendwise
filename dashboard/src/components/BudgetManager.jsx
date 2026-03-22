import { useState, useEffect } from 'react';
import { Target, Edit3, Check } from 'lucide-react';
import { formatCurrency } from '../utils/formatters.js';
import {
  getDefaultBudget, setDefaultBudget,
  getCurrentYearMonth, getBudgetProgress
} from '../services/budgetService.js';

const BudgetManager = ({ orders = [] }) => {
  const [budget, setBudget] = useState(0);
  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState('');

  const yearMonth = getCurrentYearMonth();

  // Calculate this month's spending
  const thisMonthSpent = orders.reduce((sum, o) => {
    const d = new Date(o.order_time || o.date);
    const oym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return oym === yearMonth ? sum + (o.total || 0) : sum;
  }, 0);

  useEffect(() => {
    getDefaultBudget().then(b => {
      setBudget(b);
      setInputValue(b > 0 ? b.toString() : '');
    });
  }, []);

  const handleSave = async () => {
    const amount = parseFloat(inputValue) || 0;
    await setDefaultBudget(amount);
    setBudget(amount);
    setEditing(false);
  };

  const { percentage, status } = getBudgetProgress(thisMonthSpent, budget);
  const remaining = budget - thisMonthSpent;

  const statusColors = {
    safe: 'bg-green-500',
    warning: 'bg-yellow-500',
    over: 'bg-red-500',
    none: 'bg-slate-600'
  };

  const statusTextColors = {
    safe: 'text-green-400',
    warning: 'text-yellow-400',
    over: 'text-red-400',
    none: 'text-slate-400'
  };

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const currentMonthName = monthNames[new Date().getMonth()];

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500">
          <Target className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-bold text-white">Monthly Budget</h3>
          <p className="text-slate-400 text-sm">{currentMonthName} {new Date().getFullYear()}</p>
        </div>
      </div>

      {budget > 0 ? (
        <>
          {/* Progress bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-slate-300">
                {formatCurrency(Math.round(thisMonthSpent))} spent
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400">
                  of {formatCurrency(budget)}
                </span>
                {!editing && (
                  <button onClick={() => { setEditing(true); setInputValue(budget.toString()); }}
                    className="text-slate-500 hover:text-white transition-colors">
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="h-3 bg-white/5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${statusColors[status]}`}
                style={{ width: `${Math.min(percentage, 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-2">
              <span className={`text-sm font-medium ${statusTextColors[status]}`}>
                {percentage}% used
              </span>
              <span className={`text-sm ${remaining >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {remaining >= 0
                  ? `${formatCurrency(Math.round(remaining))} remaining`
                  : `${formatCurrency(Math.round(Math.abs(remaining)))} over budget`
                }
              </span>
            </div>
          </div>

          {/* Edit mode */}
          {editing && (
            <div className="flex items-center gap-2 mt-3">
              <span className="text-slate-400">₹</span>
              <input
                type="number"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="Monthly budget"
                autoFocus
              />
              <button
                onClick={handleSave}
                className="p-2 bg-green-600 hover:bg-green-700 rounded-lg text-white transition-colors"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      ) : (
        /* No budget set */
        <div className="text-center py-4">
          {editing ? (
            <div className="flex items-center gap-2">
              <span className="text-slate-400">₹</span>
              <input
                type="number"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="e.g., 5000"
                autoFocus
              />
              <button
                onClick={handleSave}
                className="p-2 bg-green-600 hover:bg-green-700 rounded-lg text-white transition-colors"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <p className="text-slate-400 text-sm mb-3">Set a monthly budget to track your spending</p>
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm transition-colors"
              >
                Set Budget
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default BudgetManager;
