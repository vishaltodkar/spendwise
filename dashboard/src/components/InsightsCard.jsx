import { useMemo } from 'react';
import { Lightbulb } from 'lucide-react';
import { generateInsights } from '../services/insightsEngine.js';

const InsightsCard = ({ orders = [] }) => {
  const insights = useMemo(() => generateInsights(orders), [orders]);

  const typeColors = {
    success: 'bg-green-500/10 border-green-500/20 text-green-300',
    warning: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
    info: 'bg-blue-500/10 border-blue-500/20 text-blue-300'
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-gradient-to-br from-yellow-500 to-amber-500">
          <Lightbulb className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-white">Insights</h3>
          <p className="text-slate-400 text-sm">Smart spending analysis</p>
        </div>
      </div>

      {insights.length > 0 ? (
        <div className="space-y-3">
          {insights.map((insight, i) => (
            <div
              key={i}
              className={`flex items-start gap-3 p-3 rounded-lg border ${typeColors[insight.type] || typeColors.info}`}
            >
              <span className="text-lg flex-shrink-0">{insight.icon}</span>
              <p className="text-sm leading-relaxed">{insight.text}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-8 text-center text-slate-400">
          <Lightbulb className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Add more orders to unlock spending insights</p>
        </div>
      )}
    </div>
  );
};

export default InsightsCard;
