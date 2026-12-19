import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Sparkles, X } from 'lucide-react';

export type ToastKind = 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  detail?: string;
  exiting?: boolean;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id' | 'exiting'>) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((t) => clearTimeout(t));
      activeTimers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    );
    const removeTimer = setTimeout(() => {
      timersRef.current.delete(removeTimer);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
    timersRef.current.add(removeTimer);
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id' | 'exiting'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id, exiting: false }]);
      const autoTimer = setTimeout(() => {
        timersRef.current.delete(autoTimer);
        dismiss(id);
      }, 4500);
      timersRef.current.add(autoTimer);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
        >
          {toasts.map((t) => {
            const Icon =
              t.kind === 'success'
                ? CheckCircle2
                : t.kind === 'error'
                  ? XCircle
                  : t.kind === 'warning'
                    ? AlertTriangle
                    : Sparkles;
            const color =
              t.kind === 'success'
                ? 'var(--cm-success)'
                : t.kind === 'error'
                  ? 'var(--cm-error)'
                  : t.kind === 'warning'
                    ? 'var(--cm-warning)'
                    : 'var(--cm-ai)';
            return (
              <div
                key={t.id}
                className={`cm-card ${
                  t.exiting ? 'cm-toast-exit pointer-events-none' : 'cm-toast-enter pointer-events-auto'
                } p-3.5 flex items-start gap-2.5 shadow-lg`}
                style={{ borderColor: `color-mix(in srgb, ${color} 40%, var(--cm-border))` }}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5 cm-badge-enter" style={{ color }} />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="font-semibold text-[var(--cm-text)] break-words">{t.title}</div>
                  {t.detail && (
                    <div className="text-[var(--cm-text-secondary)] mt-0.5 break-words leading-relaxed">
                      {t.detail}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] active:scale-90 transition-all p-0.5 shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cm-accent)]"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
};
