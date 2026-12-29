import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-xl border border-[#d9e3f0] bg-white shadow-xl transition-transform`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e5ecf5] px-6 py-4">
          <div>
            <h3 id="modal-title" className="text-lg font-bold text-[#10284a]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-sm text-[#506581]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#506581] transition-colors hover:bg-slate-100 hover:text-[#10284a]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70dvh] overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body
  );
};
