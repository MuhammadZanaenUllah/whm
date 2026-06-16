'use client';
import Modal from './Modal';
import { AlertTriangle, Info } from 'lucide-react';

interface Props { open: boolean; onClose: () => void; onConfirm: () => void; title?: string; message: string; confirmLabel?: string; loading?: boolean; variant?: 'danger'|'warning'|'primary'; }

export default function ConfirmDialog({ open, onClose, onConfirm, title = 'Confirm', message, confirmLabel = 'Confirm', loading, variant = 'danger' }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={loading}>Cancel</button>
          <button className={`btn ${variant === 'primary' ? 'btn-primary' : variant === 'warning' ? 'btn-warning' : 'btn-danger'}`} onClick={onConfirm} disabled={loading}>
            {loading ? (
              <span className="spinner" style={{ 
                borderTopColor: variant === 'primary' ? '#00b88d' : variant === 'warning' ? '#d97706' : '#ef4444', 
                borderColor: variant === 'primary' ? 'rgba(0, 0, 0, 0.1)' : variant === 'warning' ? '#fef9c3' : '#fee2e2' 
              }} />
            ) : confirmLabel}
          </button>
        </>
      }>
      <div className="flex gap-3 items-start">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${variant === 'primary' ? 'bg-blue-50' : variant === 'warning' ? 'bg-amber-50' : 'bg-red-50'}`}>
          {variant === 'primary' ? (
            <Info size={18} className="text-blue-500" />
          ) : (
            <AlertTriangle size={18} className={variant === 'warning' ? 'text-amber-500' : 'text-red-500'} />
          )}
        </div>
        <p className="text-slate-600 text-sm leading-relaxed mt-1.5">{message}</p>
      </div>
    </Modal>
  );
}

