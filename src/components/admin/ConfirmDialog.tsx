import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requirePhrase?: string;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm Action',
  danger = false,
  requirePhrase,
  onConfirm,
  onCancel,
}) => {
  const [typed, setTyped] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTyped('');
      setSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const phraseReady = !requirePhrase || typed.trim().toUpperCase() === requirePhrase.toUpperCase();

  const handleConfirm = async () => {
    if (!phraseReady || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="bg-white dark:bg-[#222033] border border-slate-200 dark:border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {danger ? (
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#F36B8F]" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-[#5B3CC4]/10 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#5B3CC4]" />
              </div>
            )}
            <h3 id="confirm-dialog-title" className="text-base font-bold text-[#222033] dark:text-white">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{description}</p>

        {requirePhrase && (
          <div className="space-y-1.5 bg-[#F8F7FC] dark:bg-white/5 p-3 rounded-xl border border-slate-200 dark:border-white/10">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Additional Verification — Type <span className="font-mono text-[#5B3CC4] dark:text-[#FFB45C]">{requirePhrase}</span> to proceed
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requirePhrase}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#161422] text-sm font-mono text-[#222033] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5B3CC4]"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!phraseReady || submitting}
            onClick={handleConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40 transition-colors cursor-pointer ${
              danger
                ? 'bg-[#F36B8F] hover:bg-rose-600'
                : 'bg-[#5B3CC4] hover:bg-[#4b2fb0]'
            }`}
          >
            {submitting ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
