/**
 * Base modal component — accessible dialog overlay.
 * Uses role="dialog" + aria-modal + focus trap via <dialog> element.
 */

import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Max width of the card, default 28rem */
  maxWidth?: string;
}

export function Modal({ open, onClose, title, children, maxWidth = "28rem" }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
    } else {
      if (el.open) el.close();
    }
  }, [open]);

  // Close on backdrop click
  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) onClose();
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="modal-title"
      onClick={handleBackdropClick}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      <div className="modal-card" style={{ maxWidth }}>
        <div className="modal-header">
          <h2 id="modal-title" className="modal-title">{title}</h2>
          <button
            className="btn btn-ghost btn-icon"
            aria-label="Close"
            onClick={onClose}
            style={{ padding: "0.25rem", fontSize: "1.25rem", lineHeight: 1 }}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
