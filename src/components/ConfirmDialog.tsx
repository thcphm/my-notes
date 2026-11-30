import React, { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Note } from '../types/note';

/**
 * Thành phần ConfirmDialog: Hộp thoại xác nhận trước khi xóa ghi chú,
 * chỉ thực hiện xóa khi người dùng bấm nút "Xóa".
 */

interface ConfirmDialogProps {
  note: Note | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  note,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!note) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [note, onCancel]);

  if (!note) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        aria-describedby="confirm-delete-desc"
        className="w-full max-w-[420px] bg-white rounded-[12px] border border-slate-200 shadow-xl p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="confirm-delete-title"
              className="text-[16px] font-bold text-[#111827]"
            >
              Bạn có chắc muốn xóa ghi chú này?
            </h2>
            <p
              id="confirm-delete-desc"
              className="mt-1 text-[13.5px] text-slate-600 line-clamp-2"
            >
              {note.tieuDe.trim() ? note.tieuDe : note.noiDung}
            </p>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-[40px] px-5 rounded-[12px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-[40px] px-5 rounded-[12px] bg-red-600 hover:bg-red-700 text-white text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-600 cursor-pointer"
          >
            Xóa
          </button>
        </div>
      </div>
    </div>
  );
};
