import React, { useState } from 'react';
import { CheckSquare, Plus, Star } from 'lucide-react';
import {
  Note,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  Progress,
  getPriority,
  getProgress,
  subjectOf,
} from '../types/note';
import { DUE_STYLE, dueInfo } from '../utils/deadline';

/**
 * Chế độ Bảng của kho ghi chú: ba cột theo tiến độ (Chưa làm, Đang làm, Đã xong).
 * Kéo thẻ sang cột khác để đổi tiến độ; trên điện thoại dùng ô chọn tiến độ ở cuối thẻ.
 * Bộ lọc môn, tag, ngày và ô tìm kiếm của danh sách vẫn áp dụng (nhận sẵn danh sách đã lọc).
 */

interface NoteBoardProps {
  notes: Note[];
  onViewDetail: (note: Note) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
  onAddWithProgress: (progress: Progress) => void;
}

const COLUMN_DOT: Record<Progress, string> = {
  chua: 'bg-slate-400',
  dang: 'bg-[#3B6FE0]',
  xong: 'bg-emerald-500',
};

const BoardCard: React.FC<{
  note: Note;
  onViewDetail: (note: Note) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
}> = ({ note, onViewDetail, onChangeProgress }) => {
  const progress = getProgress(note);
  const subject = subjectOf(note.monHoc);
  const due = dueInfo(note.hanNop, progress === 'xong');
  const tasks = note.viecCanLam ?? [];
  const tasksDone = tasks.filter((t) => t.done).length;
  const title = note.tieuDe.trim() || note.noiDung.trim().split('\n')[0].slice(0, 60) || 'Ghi chú không tiêu đề';

  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', note.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="bg-white rounded-[10px] border border-slate-200/90 px-3 pt-2.5 pb-2 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing hover:border-slate-300"
    >
      <span aria-hidden="true" className="h-[5px] w-10 rounded-full" style={{ backgroundColor: subject.accentColor }} />
      <button
        type="button"
        onClick={() => onViewDetail(note)}
        className="text-left text-[14px] font-semibold text-[#111827] leading-snug hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
      >
        {title}
      </button>
      <span className="text-[12px] text-slate-500">{subject.name}</span>
      {(due || getPriority(note) === 'cao' || tasks.length > 0 || note.quanTrong) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {due && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${DUE_STYLE[due.tone]}`}>{due.text}</span>
          )}
          {getPriority(note) === 'cao' && progress !== 'xong' && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700">Ưu tiên Cao</span>
          )}
          {tasks.length > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-slate-600 tabular-nums"
              title={`${tasksDone} trên ${tasks.length} việc đã xong`}
            >
              <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
              {tasksDone}/{tasks.length}
            </span>
          )}
          {note.quanTrong && (
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" aria-label="Quan trọng" />
          )}
        </div>
      )}
      {/* Điện thoại: kéo thả bằng tay dễ nhầm, nên đổi cột bằng ô chọn */}
      <div className="min-[900px]:hidden flex items-center gap-2">
        <label className="text-[12px] text-slate-500" htmlFor={`board-progress-${note.id}`}>
          Tiến độ
        </label>
        <select
          id={`board-progress-${note.id}`}
          value={progress}
          onChange={(e) => onChangeProgress(note, e.target.value as Progress)}
          className="h-[30px] pl-2 pr-1 rounded-[8px] border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
        >
          {PROGRESS_LIST.map((p) => (
            <option key={p} value={p}>
              {PROGRESS_LABEL[p]}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
};

export const NoteBoard: React.FC<NoteBoardProps> = ({ notes, onViewDetail, onChangeProgress, onAddWithProgress }) => {
  const [dropTarget, setDropTarget] = useState<Progress | null>(null);

  const handleDrop = (e: React.DragEvent, progress: Progress) => {
    e.preventDefault();
    setDropTarget(null);
    const id = e.dataTransfer.getData('text/plain');
    const note = notes.find((n) => n.id === id);
    if (note && getProgress(note) !== progress) onChangeProgress(note, progress);
  };

  return (
    <div
      // contain:paint giữ các cột trượt ngang bên trong khung; thiếu nó, trình duyệt điện thoại nới rộng cả trang
      className="-mx-4 px-4 min-[900px]:mx-0 min-[900px]:px-0 flex min-[900px]:grid min-[900px]:grid-cols-3 gap-3 min-[900px]:gap-4 overflow-x-auto min-[900px]:overflow-visible snap-x snap-mandatory items-start min-[900px]:items-stretch pb-1 [contain:paint] min-[900px]:[contain:none]"
      aria-label="Bảng ghi chú theo tiến độ"
    >
      {PROGRESS_LIST.map((p) => {
        const columnNotes = notes.filter((n) => getProgress(n) === p);
        return (
          <section
            key={p}
            aria-labelledby={`board-col-${p}`}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dropTarget !== p) setDropTarget(p);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null);
            }}
            onDrop={(e) => handleDrop(e, p)}
            className={`snap-start shrink-0 w-[82%] min-[520px]:w-[300px] min-[900px]:w-auto bg-slate-100 rounded-[14px] p-2.5 flex flex-col gap-2.5 min-h-[220px] min-[900px]:max-h-[72vh] border-2 transition-colors ${
              dropTarget === p ? 'border-[#3B6FE0]' : 'border-transparent'
            }`}
          >
            <header className="flex items-center justify-between px-1.5 pt-1">
              <h3 id={`board-col-${p}`} className="flex items-center gap-2 text-[14px] font-bold text-[#111827]">
                <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${COLUMN_DOT[p]}`} />
                {PROGRESS_LABEL[p]}
              </h3>
              <span className="text-[13px] font-semibold text-slate-500 tabular-nums">{columnNotes.length}</span>
            </header>
            <ul className="flex flex-col gap-2 min-[900px]:overflow-y-auto min-[900px]:pr-0.5 flex-1">
              {columnNotes.map((note) => (
                <BoardCard key={note.id} note={note} onViewDetail={onViewDetail} onChangeProgress={onChangeProgress} />
              ))}
              {columnNotes.length === 0 && (
                <li className="px-2 py-6 text-center text-[13px] text-slate-500">
                  {p === 'xong' ? 'Chưa có ghi chú nào xong.' : 'Kéo thẻ vào đây hoặc thêm ghi chú mới.'}
                </li>
              )}
            </ul>
            <button
              type="button"
              onClick={() => onAddWithProgress(p)}
              className="inline-flex items-center gap-1.5 h-[36px] px-2.5 rounded-[10px] text-[13px] font-semibold text-slate-600 hover:bg-white hover:text-[#111827] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Thêm ghi chú</span>
            </button>
          </section>
        );
      })}
    </div>
  );
};
