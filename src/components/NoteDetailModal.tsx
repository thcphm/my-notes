import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  Lightbulb,
  ListChecks,
  MessageCircle,
  Pencil,
  Sparkles,
  Star,
  Tags,
  Trash2,
  X,
  Network,
} from 'lucide-react';
import { openMindMap } from './MindMap';
import {
  Note,
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  getPriority,
  getProgress,
  subjectOf,
} from '../types/note';
import { DUE_STYLE, calendarUrl, downloadIcs, dueInfo } from '../utils/deadline';
import { formatDateTimeDisplay } from '../utils/storage';
import { getReminderState } from '../utils/reminders';
import { isNativeApp } from '../platform/native';

/**
 * Thành phần NoteDetailModal: Hộp thoại xem đầy đủ nội dung ghi chú.
 * Thanh AI 1 chạm ngay trên nội dung: Tóm tắt, Việc cần làm, Giải thích dễ hiểu, Gợi ý tag và ưu tiên, Hỏi trợ lý
 * (mở ngăn chat bên phải với ghi chú này làm ngữ cảnh). Kết quả AI hiện ngay dưới thanh.
 * chuyển vào lưu trữ hoặc khôi phục, sửa, xóa ghi chú.
 */

interface NoteDetailModalProps {
  note: Note | null;
  onClose: () => void;
  onEdit: (note: Note) => void;
  onDelete: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onUpdate: (id: string, patch: Partial<Note>) => void;
}

export const NoteDetailModal: React.FC<NoteDetailModalProps> = ({
  note,
  onClose,
  onEdit,
  onDelete,
  onToggleArchive,
  onUpdate,
}) => {
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionItems, setActionItems] = useState<string[] | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [explain, setExplain] = useState<string | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [tagSuggest, setTagSuggest] = useState<{ tags: string[]; uuTien: string } | null>(null);
  const [isTagging, setIsTagging] = useState(false);

  // Đặt lại trạng thái tóm tắt khi mở một ghi chú khác
  useEffect(() => {
    setSummary(null);
    setAiError(null);
    setIsSummarizing(false);
    setCopied(false);
    setActionItems(null);
    setIsExtracting(false);
    setExplain(null);
    setIsExplaining(false);
    setTagSuggest(null);
    setIsTagging(false);
  }, [note?.id]);

  // Đóng hộp thoại khi nhấn phím Escape
  useEffect(() => {
    if (!note) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [note, onClose]);

  if (!note) return null;

  const subject = subjectOf(note.monHoc);

  const handleSummarize = async () => {
    setIsSummarizing(true);
    setAiError(null);
    setCopied(false);

    try {
      const response = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: note.tieuDe,
          content: note.noiDung,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data?.summary) {
        setAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      setSummary(data.summary);
    } catch {
      setAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleExtractActions = async () => {
    setIsExtracting(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/action-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: note.tieuDe, content: note.noiDung }),
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data?.items)) {
        setAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      setActionItems(data.items);
    } catch {
      setAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleExplain = async () => {
    setIsExplaining(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: note.tieuDe, content: note.noiDung }),
      });
      const data = await response.json();
      if (!response.ok || typeof data?.explain !== 'string') {
        setAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      setExplain(data.explain);
    } catch {
      setAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsExplaining(false);
    }
  };

  const handleSuggestTags = async () => {
    setIsTagging(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/suggest-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: note.tieuDe, content: note.noiDung, available: note.tags ?? [] }),
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data?.tags)) {
        setAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      setTagSuggest({ tags: data.tags as string[], uuTien: String(data.uuTien ?? '') });
    } catch {
      setAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsTagging(false);
    }
  };

  const handleCopySummary = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt hạn chế clipboard
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="w-full max-w-[600px] max-h-[90vh] overflow-y-auto bg-white rounded-[12px] border border-slate-200 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Vạch màu theo môn */}
        <div
          aria-hidden="true"
          className="h-[5px] w-full"
          style={{ backgroundColor: subject.accentColor }}
        />

        <div className="p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
          {/* Header thông tin môn, ngày giờ và nút đóng */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="px-3 py-1 rounded-full text-[12px] font-semibold"
                style={{
                  backgroundColor: subject.badgeBg,
                  color: subject.badgeText,
                }}
              >
                {subject.code} · {subject.name}
              </span>

              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 tabular-nums">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {formatDateTimeDisplay(note.ngay, note.gio)}
              </span>

              {note.quanTrong && (
                <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-amber-600">
                  <Star
                    className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]"
                    aria-hidden="true"
                  />
                  Quan trọng
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[13px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Đóng</span>
            </button>
          </div>

          {/* Thanh AI 1 chạm, ngay trên nội dung ghi chú */}
          <div className="flex flex-col gap-3">
            <div role="toolbar" aria-label="Thao tác AI cho ghi chú này" className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-[12px] bg-[#F6F8FD] border border-[#DCE5F8]">
              {[
                { key: 'sum', label: isSummarizing ? 'Đang tóm tắt...' : 'Tóm tắt', icon: Sparkles, run: handleSummarize, busy: isSummarizing },
                { key: 'todo', label: isExtracting ? 'Đang trích...' : 'Việc cần làm', icon: ListChecks, run: handleExtractActions, busy: isExtracting },
                { key: 'explain', label: isExplaining ? 'Đang giải thích...' : 'Giải thích dễ hiểu', icon: Lightbulb, run: handleExplain, busy: isExplaining },
                { key: 'tags', label: isTagging ? 'Đang gợi ý...' : 'Gợi ý tag, ưu tiên', icon: Tags, run: handleSuggestTags, busy: isTagging },
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => void b.run()}
                  disabled={b.busy}
                  className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-[9px] bg-white hover:bg-[#EAF0FC] border border-slate-200 text-[#2B5BC7] text-[12.5px] font-semibold disabled:opacity-60 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                >
                  <b.icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{b.label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => openMindMap({ topic: note.tieuDe || 'Ghi chú này', ids: [note.id] })}
                className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-[9px] text-[12.5px] font-semibold text-[#2B5BC7] hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                <Network className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sơ đồ tư duy</span>
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('copilot:ask', { detail: {} }))}
                className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-[9px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#3B6FE0]"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hỏi trợ lý</span>
              </button>
            </div>

            {aiError && (
              <p role="alert" className="text-[13px] font-medium text-red-600">
                {aiError}
              </p>
            )}

            {summary && (
              <div className="bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[#2B5BC7]">
                    Tóm tắt bởi AI
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span className="text-emerald-700">Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[13.5px] text-slate-700 leading-relaxed">
                  {summary}
                </p>
              </div>
            )}

            {actionItems && (
              <div className="bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex flex-col gap-2">
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#2B5BC7]">
                  Việc cần làm (AI trích từ ghi chú)
                </span>
                {actionItems.length === 0 ? (
                  <p className="text-[13.5px] text-slate-600">
                    Ghi chú này không nêu việc cần làm nào.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {actionItems.map((item, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-2 text-[13.5px] text-slate-700 leading-relaxed"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-[3px] w-3.5 h-3.5 rounded-[4px] border border-slate-400 shrink-0"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {actionItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate(note.id, {
                        viecCanLam: actionItems.map((text) => ({ text, done: false })),
                      });
                      setActionItems(null);
                    }}
                    className="self-start inline-flex items-center gap-1.5 px-3 h-[34px] rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lưu thành checklist của ghi chú</span>
                  </button>
                )}
              </div>
            )}

            {explain && (
              <div className="bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[#2B5BC7]">Giải thích dễ hiểu (AI)</span>
                  <button type="button" onClick={() => setExplain(null)} aria-label="Ẩn phần giải thích" className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]">
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[13.5px] text-slate-700 leading-relaxed whitespace-pre-wrap">{explain}</p>
              </div>
            )}

            {tagSuggest && (
              <div className="bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex flex-col gap-2">
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#2B5BC7]">AI gợi ý tag và độ ưu tiên</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {tagSuggest.tags.map((tag) => (
                    <span key={tag} className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[12px] font-medium">#{tag}</span>
                  ))}
                  {tagSuggest.uuTien in PRIORITY_LABEL && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[12px] font-semibold">
                      Ưu tiên: {PRIORITY_LABEL[tagSuggest.uuTien as keyof typeof PRIORITY_LABEL]}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const uu = tagSuggest.uuTien in PRIORITY_LABEL ? (tagSuggest.uuTien as keyof typeof PRIORITY_LABEL) : getPriority(note);
                      onUpdate(note.id, {
                        tags: Array.from(new Set([...(note.tags ?? []), ...tagSuggest.tags])).slice(0, 5),
                        uuTien: uu,
                        quanTrong: uu === 'cao' ? true : note.quanTrong,
                      });
                      setTagSuggest(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 h-[34px] rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Áp dụng cho ghi chú</span>
                  </button>
                  <button type="button" onClick={() => setTagSuggest(null)} className="px-3 h-[34px] rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]">
                    Bỏ qua
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Tiêu đề & Nội dung đầy đủ */}
          <div>
            <h2
              id="detail-modal-title"
              className="text-[20px] font-bold text-[#111827] leading-snug"
            >
              {note.tieuDe.trim() ? note.tieuDe : 'Ghi chú không tiêu đề'}
            </h2>
            <p className="mt-3 text-[14.5px] text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
              {note.noiDung}
            </p>

            {/* Độ ưu tiên và tag */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${PRIORITY_STYLE[getPriority(note)]}`}
              >
                Ưu tiên: {PRIORITY_LABEL[getPriority(note)]}
              </span>
              {(note.tags ?? []).map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[12px] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          {/* Hạn nộp: trạng thái, thêm vào Google Calendar, tải file lịch */}
          {note.hanNop && dueInfo(note.hanNop, getProgress(note) === 'xong') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-bold tracking-wider text-slate-600 uppercase mr-1">
                Hạn nộp
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                  DUE_STYLE[dueInfo(note.hanNop, getProgress(note) === 'xong')!.tone]
                }`}
              >
                {dueInfo(note.hanNop, getProgress(note) === 'xong')!.text}
              </span>
              <a
                href={calendarUrl(note) ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-[10px] bg-[#EEF3FD] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[12.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm vào Google Calendar</span>
              </a>
              {!isNativeApp() && (
                <button
                  type="button"
                  onClick={() => downloadIcs([note], getReminderState().offsets, `han-nop-${note.id}.ics`)}
                  title="Tải file lịch .ics, mở bằng Outlook, Lịch Windows hoặc điện thoại; lời nhắc theo cài đặt ở trang Lịch và kế hoạch"
                  className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lịch trên máy (.ics)</span>
                </button>
              )}
            </div>
          )}

          {/* Chọn tiến độ của ghi chú */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-bold tracking-wider text-slate-600 uppercase mr-1">
              Tiến độ
            </span>
            {PROGRESS_LIST.map((p) => {
              const isSelected = getProgress(note) === p;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onUpdate(note.id, { tienDo: p })}
                  className={`h-[34px] px-3.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                    isSelected
                      ? p === 'xong'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {PROGRESS_LABEL[p]}
                </button>
              );
            })}
          </div>

          {/* Checklist việc cần làm đã lưu trong ghi chú */}
          {note.viecCanLam && note.viecCanLam.length > 0 && (
            <div className="bg-emerald-50/60 border border-emerald-100 rounded-[12px] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold uppercase tracking-wider text-emerald-700">
                  Việc cần làm · {note.viecCanLam.filter((t) => t.done).length}/{note.viecCanLam.length} xong
                </span>
                <button
                  type="button"
                  onClick={() => onUpdate(note.id, { viecCanLam: [] })}
                  className="text-[12.5px] font-medium text-slate-500 hover:text-red-600 rounded px-1.5 py-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  Bỏ danh sách
                </button>
              </div>
              <ul className="flex flex-col gap-1.5">
                {note.viecCanLam.map((task, index) => (
                  <li key={index}>
                    <label className="flex items-start gap-2 text-[13.5px] text-slate-700 leading-relaxed cursor-pointer">
                      <input
                        type="checkbox"
                        checked={task.done}
                        onChange={() =>
                          onUpdate(note.id, {
                            viecCanLam: note.viecCanLam!.map((t, i) =>
                              i === index ? { ...t, done: !t.done } : t
                            ),
                          })
                        }
                        className="mt-[3px] w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span className={task.done ? 'line-through text-slate-400' : ''}>{task.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Hàng nút chức năng cuối hộp thoại */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => onToggleArchive(note)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
            >
              {note.luuTru ? (
                <>
                  <ArchiveRestore className="w-4 h-4" aria-hidden="true" />
                  <span>Khôi phục</span>
                </>
              ) : (
                <>
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  <span>Chuyển vào Lưu trữ</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(note)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] border border-slate-200 bg-white hover:bg-slate-50 text-[#2B5BC7] text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sửa</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(note)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
