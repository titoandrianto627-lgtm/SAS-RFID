import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requiredPhrase?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  destructive = false,
  requiredPhrase,
  onConfirm,
  onCancel,
}) => {
  const [typedPhrase, setTypedPhrase] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const phraseMismatch = Boolean(requiredPhrase && typedPhrase !== requiredPhrase);

  const handleConfirm = async () => {
    if (phraseMismatch || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      setTypedPhrase('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2D243C]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-[#F0EAE4] rounded-[26px] shadow-2xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                destructive ? 'bg-[#FCE9E3] text-[#DE6E58]' : 'bg-[#EFEAF9] text-[#8B78E6]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#2D243C]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setTypedPhrase('');
              onCancel();
            }}
            className="text-[#8E82A1] hover:text-[#2D243C] p-1.5 rounded-xl hover:bg-[#F5F0EB] transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">{description}</p>

        {requiredPhrase && (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Ketik <span className="font-mono font-semibold text-rose-700">{requiredPhrase}</span> untuk konfirmasi:
            </label>
            <input
              type="text"
              value={typedPhrase}
              onChange={(e) => setTypedPhrase(e.target.value)}
              placeholder={requiredPhrase}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 focus:bg-white font-mono"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              setTypedPhrase('');
              onCancel();
            }}
            className="px-4 py-2.5 text-sm font-medium text-[#5A4D6D] bg-[#F5F0EB] hover:bg-[#EBE3DC] rounded-xl transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={phraseMismatch || submitting}
            onClick={handleConfirm}
            className={`px-4 py-2.5 text-sm font-semibold text-white rounded-xl transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed shadow-sm ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                : 'bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] shadow-[0_6px_14px_rgba(119,98,212,0.28)]'
            }`}
          >
            {submitting ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
