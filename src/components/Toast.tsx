import React from 'react';
import { X } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useSchool();
  if (toasts.length === 0) return null;

  const toneClasses = {
    success: 'border-emerald-200 bg-white text-emerald-950',
    warning: 'border-amber-200 bg-white text-amber-950',
    error: 'border-red-200 bg-white text-red-950',
    info: 'border-[#d9e3f0] bg-white text-[#10284a]',
  };

  const labelByTone = {
    success: 'Saved',
    warning: 'Notice',
    error: 'Error',
    info: 'Update',
  };

  return (
    <div
      className="no-print fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg ${toneClasses[toast.tone]}`}
        >
          <div>
            <span className="font-semibold">{labelByTone[toast.tone]}: </span>
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
