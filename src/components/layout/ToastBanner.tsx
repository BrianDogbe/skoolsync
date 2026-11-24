import { X } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';

export function ToastBanner() {
  const { toast, dismissToast } = useSchool();
  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
      : toast.tone === 'info'
        ? 'border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
        : 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100';

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed right-5 bottom-5 z-50 max-w-sm"
    >
      <div
        className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-sm ${toneClass}`}
      >
        <span>{toast.text}</span>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss notification"
          className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
