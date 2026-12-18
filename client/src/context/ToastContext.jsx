import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { classNames } from '../utils/format.js';

const ToastContext = createContext(null);
let nextId = 0;

const toneStyles = {
  success: {
    wrapper: 'border-success/25 bg-elevated text-ink',
    icon: 'text-success',
    Icon: CheckCircle2,
  },
  error: {
    wrapper: 'border-error/25 bg-elevated text-ink',
    icon: 'text-error',
    Icon: AlertCircle,
  },
  info: {
    wrapper: 'border-info/25 bg-elevated text-ink',
    icon: 'text-info',
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = 'success') => {
    const id = ++nextId;
    setToasts((current) => [...current, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((item) => {
          const tone = toneStyles[item.type] || toneStyles.info;
          const Icon = tone.Icon;
          return (
            <div
              key={item.id}
              className={classNames(
                'animate-fade-up flex items-start gap-3 rounded-2xl border p-3.5 shadow-soft',
                tone.wrapper
              )}
              role={item.type === 'error' ? 'alert' : 'status'}
            >
              <Icon className={classNames('mt-0.5 h-5 w-5 shrink-0', tone.icon)} />
              <p className="text-sm font-medium leading-5">{item.message}</p>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return context;
}
