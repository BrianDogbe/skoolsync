import { useEffect, useId, useState } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * For actions that can't be undone: the person must type this exact text
   * (e.g. a school's name) before the confirm button works.
   */
  requireTypedText?: string;
}

/** Confirmation step for destructive actions. The confirm button names the action. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  requireTypedText,
}: ConfirmDialogProps) {
  const inputId = useId();
  const [typed, setTyped] = useState('');

  // Start empty every time the dialog opens.
  useEffect(() => {
    if (open) setTyped('');
  }, [open]);

  const matches = !requireTypedText || typed.trim() === requireTypedText.trim();

  return (
    <Modal open={open} onClose={onCancel} title={title} size="md">
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{message}</p>
      {requireTypedText ? (
        <div className="mt-4">
          <label htmlFor={inputId} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            To confirm, type <span className="font-semibold text-zinc-950 dark:text-zinc-50">{requireTypedText}</span>
          </label>
          <input
            id={inputId}
            type="text"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-red-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
      ) : null}
      <div className="mt-5 flex items-center justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={!matches}
          className="min-h-10 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
