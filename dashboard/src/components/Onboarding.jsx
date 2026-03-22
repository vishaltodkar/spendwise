import { useState } from 'react';
import { ChevronRight, ExternalLink } from 'lucide-react';

const steps = [
  {
    title: 'Welcome to Spendwise',
    description: 'Track your spending across Zomato, Swiggy, Blinkit, Zepto, and more — all in one place. Your data stays completely local on your device.',
    icon: '💰'
  },
  {
    title: 'Open Your Platforms',
    description: 'The extension automatically extracts your order history when you visit any of these platforms. Open them in separate tabs to get started.',
    icon: '🌐',
    links: [
      { name: 'Zomato', url: 'https://www.zomato.com/order/history', color: '#E23744' },
      { name: 'Swiggy', url: 'https://www.swiggy.com/my-account/orders', color: '#FC8019' },
      { name: 'Blinkit', url: 'https://blinkit.com/account/orders', color: '#F7CA00' },
      { name: 'Zepto', url: 'https://www.zepto.com/account/orders', color: '#8B3DFF' }
    ]
  },
  {
    title: 'Click Sync to Import',
    description: 'Once your platform tabs are open, click the "Sync Orders" button in the header to import all your order history. New orders will sync automatically when you browse.',
    icon: '🔄'
  }
];

const Onboarding = ({ onComplete }) => {
  const [step, setStep] = useState(0);

  const handleNext = () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      onComplete();
    }
  };

  const current = steps[step];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-6">
      <div className="card max-w-lg w-full text-center">
        <div className="text-5xl mb-6">{current.icon}</div>
        <h2 className="text-2xl font-bold text-white mb-3">{current.title}</h2>
        <p className="text-slate-300 mb-6 leading-relaxed">{current.description}</p>

        {current.links && (
          <div className="grid grid-cols-2 gap-3 mb-6">
            {current.links.map(link => (
              <a
                key={link.name}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-lg border border-white/10 text-white transition-colors"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: link.color }} />
                {link.name}
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            ))}
          </div>
        )}

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`w-2 h-2 rounded-full transition-all ${
                i === step ? 'bg-purple-500 w-6' : i < step ? 'bg-purple-400' : 'bg-white/20'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between">
          <button
            onClick={onComplete}
            className="text-sm text-slate-400 hover:text-white transition-colors"
          >
            Skip
          </button>
          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
          >
            {step < steps.length - 1 ? 'Next' : 'Get Started'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
