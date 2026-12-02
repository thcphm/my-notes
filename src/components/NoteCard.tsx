import React from 'react';
import { ChevronRight, Clock, Pencil, Star, Trash2 } from 'lucide-react';
import {
  Note,
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  PROGRESS_STYLE,
  Priority,
  Progress,
  TaskItem,
  SubjectCode,
  subjectOf,
} from '../types/note';
import { DUE_STYLE, dueInfo } from '../utils/deadline';
import { formatDateTimeDisplay } from '../utils/storage';

/**
 * Thành phần NoteCard: Hiển thị một thẻ ghi chú học tập với vạch màu theo môn học,
 * thời gian, nhãn mã môn, tiêu đề, ngôi sao quan trọng, nội dung rút gọn 2 dòng
 * và hàng nút thao tác (Sửa, Xóa, Chi tiết). Hỗ trợ chế độ xem trước (isPreview).
 */

interface NoteCardProps {
  ngay: string;
  gio: string;
  tieuDe: string;
  noiDung: string;
  monHoc: SubjectCode | '';
  quanTrong: boolean;
  tags?: string[];
  uuTien?: Priority;
  tasks?: TaskItem[];
  tienDo?: Progress;
  hanNop?: string;
  onChangeProgress?: (note: Note, progress: Progress) => void;
  note?: Note;
  isPreview?: boolean;
  onEdit?: (note: Note) => void;
  onDelete?: (note: Note) => void;
  onViewDetail?: (note: Note) => void;
  /** Bấm nhãn ưu tiên hoặc tag trên thẻ để lọc danh sách theo nhãn đó */
  onSelectPriority?: (priority: Priority) => void;
  onSelectTag?: (tag: string) => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  ngay,
  gio,
  tieuDe,
  noiDung,
  monHoc,
  quanTrong,
  tags = [],
  uuTien,
  tasks = [],
  tienDo = 'chua',
  hanNop,
  onChangeProgress,
  note,
  isPreview = false,
  onEdit,
  onDelete,
  onViewDetail,
  onSelectPriority,
  onSelectTag,
}) => {
  const subjectMeta = monHoc ? subjectOf(monHoc) : null;
  const accentColor = subjectMeta?.accentColor ?? '#CBD5E1';
  const badgeBg = subjectMeta?.badgeBg ?? '#F1F5F9';
  const badgeText = subjectMeta?.badgeText ?? '#64748B';

  const displayTime =
    ngay || gio
      ? formatDateTimeDisplay(ngay, gio)
      : isPreview
        ? '--/--/---- · --:--'
        : '--/--/---- · --:--';

  const due = dueInfo(hanNop, tienDo === 'xong');
  const hasTitle = tieuDe.trim().length > 0;
  const hasContent = noiDung.trim().length > 0;

  return (
    <article className="bg-white rounded-[12px] border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)]">
      {/* Vạch màu trên cùng theo môn học */}
      <div
        aria-hidden="true"
        className="h-[4px] w-full"
        style={{ backgroundColor: accentColor }}
      />

      <div className="p-4 flex-1 flex flex-col">
        {/* Hàng thời gian và nhãn mã môn */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-slate-500 tabular-nums min-w-0">
            <Clock className="w-3.5 h-3.5 text-[#3B6FE0] shrink-0" style={{ color: accentColor }} aria-hidden="true" />
            <span className="truncate">{displayTime}</span>
          </div>
          <span
            className="px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold tracking-wide shrink-0"
            style={{ backgroundColor: badgeBg, color: badgeText }}
          >
            {subjectMeta ? (subjectMeta.kind === 'khac' ? subjectMeta.name : subjectMeta.code) : 'CHƯA CHỌN'}
          </span>
        </div>

        {/* Tiêu đề và ngôi sao quan trọng */}
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <h3
            className={`text-[15px] font-bold leading-snug break-words ${
              hasTitle ? 'text-[#111827]' : 'text-slate-400 font-semibold'
            }`}
          >
            {hasTitle
              ? tieuDe
              : isPreview
                ? 'Tiêu đề ghi chú'
                : 'Ghi chú không tiêu đề'}
          </h3>
          {quanTrong && (
            <Star
              aria-label="Ghi chú quan trọng"
              className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B] shrink-0 mt-0.5"
            />
          )}
        </div>

        {/* Nội dung rút gọn 2 dòng */}
        <p
          className={`text-[13px] leading-relaxed line-clamp-2 min-h-[42px] break-words ${
            hasContent ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          {hasContent
            ? noiDung
            : isPreview
              ? 'Nội dung bạn nhập sẽ hiển thị ở đây.'
              : ''}
        </p>

        {/* Độ ưu tiên và tag */}
        {(uuTien || tags.length > 0 || tasks.length > 0 || due) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {uuTien &&
              (onSelectPriority ? (
                <button
                  type="button"
                  onClick={() => onSelectPriority(uuTien)}
                  title={`Xem các ghi chú ưu tiên ${PRIORITY_LABEL[uuTien]}`}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer hover:ring-1 hover:ring-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${PRIORITY_STYLE[uuTien]}`}
                >
                  Ưu tiên: {PRIORITY_LABEL[uuTien]}
                </button>
              ) : (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${PRIORITY_STYLE[uuTien]}`}>
                  Ưu tiên: {PRIORITY_LABEL[uuTien]}
                </span>
              ))}
            {tags.slice(0, 3).map((tag) =>
              onSelectTag ? (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  title={`Xem các ghi chú gắn tag #${tag}`}
                  className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                >
                  #{tag}
                </button>
              ) : (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                  #{tag}
                </span>
              )
            )}
            {due && (
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${DUE_STYLE[due.tone]}`}>
                {due.text}
              </span>
            )}
            {tasks.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
                Việc: {tasks.filter((t) => t.done).length}/{tasks.length}
              </span>
            )}
            {tags.length > 3 && (
              <span className="text-[11px] text-slate-500">
                +{tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hàng nút thao tác phía dưới */}
      <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isPreview || !note}
            onClick={() => note && onEdit?.(note)}
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold rounded-md px-1.5 py-1 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] disabled:opacity-75 disabled:cursor-default cursor-pointer"
            style={{ color: subjectMeta ? subjectMeta.accentColor : '#3B6FE0' }}
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sửa</span>
          </button>

          <button
            type="button"
            disabled={isPreview || !note}
            onClick={() => note && onDelete?.(note)}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 rounded-md px-1.5 py-1 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-75 disabled:cursor-default cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xóa</span>
          </button>

          {isPreview || !note ? (
            <span className={`px-2 py-0.5 rounded-full border text-[11.5px] font-semibold ${PROGRESS_STYLE[tienDo]}`}>
              {PROGRESS_LABEL[tienDo]}
            </span>
          ) : (
            <select
              value={tienDo}
              onChange={(e) => onChangeProgress?.(note, e.target.value as Progress)}
              aria-label={`Tiến độ của ghi chú ${tieuDe || 'không tiêu đề'}`}
              className={`h-[26px] pl-2 pr-1 rounded-full border text-[11.5px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${PROGRESS_STYLE[tienDo]}`}
            >
              {PROGRESS_LIST.map((p) => (
                <option key={p} value={p}>
                  {PROGRESS_LABEL[p]}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          disabled={isPreview || !note}
          onClick={() => note && onViewDetail?.(note)}
          aria-label={
            hasTitle ? `Xem chi tiết ghi chú ${tieuDe}` : 'Xem chi tiết ghi chú'
          }
          className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-slate-600 hover:text-[#111827] rounded-md px-2 py-1 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] disabled:opacity-75 disabled:cursor-default cursor-pointer transition-colors"
        >
          <span>Chi tiết</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
