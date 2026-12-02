import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Columns3, LayoutGrid, Network, Plus, Search, Sparkles, X } from 'lucide-react';
import {
  CategoryFilter,
  Note,
  SUBJECT_LIST,
  SortOrder,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  Progress,
  PRIORITY_LABEL,
  PRIORITY_LIST,
  Priority,
  SubjectCode,
  getPriority,
  getProgress,
  subjectOf,
} from '../types/note';
import { TagStat } from './CategoryManager';
import { Briefing } from './Briefing';
import { formatDateToDisplay } from '../utils/storage';
import { InsightsBanner } from './InsightsBanner';
import { NoteCard } from './NoteCard';
import { NoteBoard } from './NoteBoard';
import { openMindMap } from './MindMap';
import { VoiceNote } from './VoiceNote';
import { DraftNote } from './ChatAssistant';

export interface AiSearchState {
  loading: boolean;
  error: string | null;
  answer: string | null;
  outside: boolean;
}

/**
 * Thành phần NoteList (Màn hình 01): Hiển thị tiêu đề chính, thanh tìm kiếm tức thì,
 * nút thêm ghi chú mới, điều khiển sắp xếp, lưới thẻ ghi chú (3 cột trên desktop,
 * 1 cột khi < 900px) hoặc bảng ba cột theo tiến độ (NoteBoard), và khối thống kê theo từng môn học ở cuối trang.
 */

/** Số ghi chú hiện trên mỗi trang của danh sách (lưới 3 cột x 3 hàng). */
const PAGE_SIZE = 9;

/** Cách xem kho ghi chú: lưới thẻ có phân trang, hoặc bảng ba cột theo tiến độ. Nhớ lựa chọn trong trình duyệt. */
type ViewMode = 'list' | 'board';
const VIEW_KEY = 'my_notes_view_v1';
function loadView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'board' ? 'board' : 'list';
  } catch {
    return 'list';
  }
}

interface NoteListProps {
  notes: Note[];
  allActiveNotes: Note[];
  searchQuery: string;
  sortOrder: SortOrder;
  activeCategory: CategoryFilter | null;
  activeSubject: SubjectCode | null;
  onSearchChange: (value: string) => void;
  onSortChange: (order: SortOrder) => void;
  onAddNew: () => void;
  onAddWithProgress: (progress: Progress) => void;
  onEditNote: (note: Note) => void;
  onDeleteNote: (note: Note) => void;
  onViewDetail: (note: Note) => void;
  onResetFilters: () => void;
  tagStats: TagStat[];
  activeTag: string | null;
  onSelectTag: (tag: string | null) => void;
  aiSearch: AiSearchState;
  onAskAi: () => void;
  onClearAi: () => void;
  activeProgress: Progress | null;
  onSelectProgress: (progress: Progress | null) => void;
  activePriority: Priority | null;
  onSelectPriority: (priority: Priority | null) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
  onVoiceSave: (draft: DraftNote) => void;
  activeDay: string | null;
  onSelectDay: (isoDate: string | null) => void;
  allNotes: Note[];
}

export const NoteList: React.FC<NoteListProps> = ({
  notes,
  allActiveNotes,
  searchQuery,
  sortOrder,
  activeCategory,
  activeSubject,
  onSearchChange,
  onSortChange,
  onAddNew,
  onAddWithProgress,
  onEditNote,
  onDeleteNote,
  onViewDetail,
  onResetFilters,
  tagStats,
  activeTag,
  onSelectTag,
  aiSearch,
  onAskAi,
  onClearAi,
  activeProgress,
  onSelectProgress,
  activePriority,
  onSelectPriority,
  onChangeProgress,
  onVoiceSave,
  activeDay,
  onSelectDay,
  allNotes,
}) => {
  // Phân trang: mỗi trang 9 ghi chú; đổi bộ lọc, tìm kiếm hay sắp xếp thì về trang 1
  const [page, setPage] = useState(1);
  const [view, setViewState] = useState<ViewMode>(loadView);
  const setView = (next: ViewMode) => {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Bỏ qua lỗi localStorage
    }
  };
  const listTopRef = useRef<HTMLDivElement>(null);
  const totalPages = Math.max(1, Math.ceil(notes.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageNotes = notes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, sortOrder, activeCategory, activeSubject, activeTag, activeProgress, activePriority, aiSearch.answer]);

  const goToPage = (next: number) => {
    setPage(Math.min(totalPages, Math.max(1, next)));
    listTopRef.current?.scrollIntoView({ block: 'start' });
  };

  const formattedCount =
    notes.length > 0 && notes.length < 10
      ? `0${notes.length}`
      : `${notes.length}`;

  const getSectionLabel = (): string => {
    if (activeDay) return `Ghi chú ngày ${formatDateToDisplay(activeDay)}`;
    if (activeSubject) {
      return subjectOf(activeSubject).kind === 'khac' ? `Ghi chú nhóm ${subjectOf(activeSubject).name}` : `Ghi chú môn ${subjectOf(activeSubject).name}`;
    }
    switch (activeCategory) {
      case 'today':
        return 'Ghi chú hôm nay';
      case 'last5':
        return 'Ghi chú 5 ngày qua';
      case 'important':
        return 'Ghi chú quan trọng';
      case 'archived':
        return 'Ghi chú đã lưu trữ';
      default:
        return aiSearch.answer
          ? 'Ghi chú AI tìm được'
          : activePriority
            ? `Ghi chú ưu tiên ${PRIORITY_LABEL[activePriority]}`
          : activeTag
            ? `Ghi chú gắn tag #${activeTag}`
            : 'Ghi chú gần đây';
    }
  };

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    activeTag !== null ||
    activeProgress !== null ||
    activePriority !== null ||
    activeDay !== null ||
    activeSubject !== null ||
    (activeCategory !== null && activeCategory !== 'all');

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-6">
      {/* Dải số liệu nhanh ngay trên tiêu đề kho ghi chú */}
      <InsightsBanner notes={allNotes} activeDay={activeDay} onSelectDay={onSelectDay} onOpenDetail={onViewDetail} />

      {/* Tiêu đề trang và mô tả */}
      <div className="-mt-1">
        <h1 className="text-[24px] min-[900px]:text-[32px] font-bold text-[#111827] tracking-tight leading-tight">
          Kho ghi chú thông minh
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          Ghi chú học tập và cá nhân: {SUBJECT_LIST.map((sub) => sub.name).join(', ')}.
        </p>
      </div>

      {/* Bản tin hôm nay: chỉ hiện ở danh sách đầy đủ, không hiện khi đang lọc hay tìm */}
      {activeCategory === 'all' && !activeSubject && !activeTag && !activeProgress && !activePriority && !activeDay && !searchQuery.trim() && (
        <Briefing notes={allActiveNotes} onOpenDetail={onViewDetail} />
      )}

      {/* Thanh tìm kiếm và nút Thêm ghi chú */}
      <div className="flex flex-wrap min-[900px]:flex-nowrap items-center gap-2 min-[900px]:gap-3.5">
        <div className="relative flex-1 min-w-full min-[520px]:min-w-[240px]">
          <Search
            className="w-4.5 h-4.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) onAskAi();
            }}
            placeholder="Tìm theo từ khóa, hoặc gõ câu hỏi rồi bấm Hỏi AI..."
            aria-label="Tìm kiếm ghi chú theo từ khóa hoặc câu hỏi"
            className="w-full h-[46px] pl-11 pr-4 bg-white border border-slate-200/90 rounded-[12px] text-[14px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0] transition"
          />
        </div>

        <VoiceNote onSave={onVoiceSave} />

        <button
          type="button"
          onClick={onAskAi}
          disabled={!searchQuery.trim()}
          className="h-[46px] px-5 max-[519px]:flex-1 bg-[#EEF3FD] hover:bg-[#DCE7FA] text-[#2B5BC7] font-semibold text-[14px] rounded-[12px] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Hỏi AI</span>
        </button>

        <button
          type="button"
          onClick={onAddNew}
          className="h-[46px] px-6 hidden min-[900px]:inline-flex bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white font-semibold text-[14px] rounded-[12px] items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Thêm ghi chú</span>
        </button>
      </div>

      {/* Kết quả tìm kiếm ngữ nghĩa bằng AI */}
      {aiSearch.error && (
        <p role="alert" className="-mt-2 text-[13px] font-medium text-red-600">
          {aiSearch.error}
        </p>
      )}
      {aiSearch.answer && (
        <div className="-mt-2 bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span
              className={`text-[12px] font-bold uppercase tracking-wider ${
                aiSearch.outside ? 'text-amber-700' : 'text-[#2B5BC7]'
              }`}
            >
              {aiSearch.outside
                ? 'Ghi chú không có: AI trả lời bằng kiến thức chung, nên kiểm tra lại'
                : 'AI trả lời từ ghi chú của bạn'}
            </span>
            <p className="text-[14px] text-slate-700 leading-relaxed">
              {aiSearch.answer}
            </p>
          </div>
          <button
            type="button"
            onClick={onClearAi}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[13px] font-medium text-slate-500 hover:bg-white hover:text-slate-800 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Đóng</span>
          </button>
        </div>
      )}

      {/* Hàng nút lọc theo tiến độ */}
      <div className="-mt-2 flex flex-wrap items-center gap-2" aria-label="Lọc theo tiến độ">
        <span className="text-[13px] font-semibold text-slate-600 mr-1">
          Tiến độ
        </span>
        {PROGRESS_LIST.map((p) => {
          const isSelected = activeProgress === p;
          const count = allActiveNotes.filter((n) => getProgress(n) === p).length;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectProgress(isSelected ? null : p)}
              className={`px-3 py-1 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                isSelected
                  ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {PROGRESS_LABEL[p]} <span className="font-medium tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Hàng nút lọc theo độ ưu tiên (bấm nhãn ưu tiên trên thẻ cũng lọc theo cách này) */}
      <div className="-mt-2 flex flex-wrap items-center gap-2" aria-label="Lọc theo độ ưu tiên">
        <span className="text-[13px] font-semibold text-slate-600 mr-1">Ưu tiên</span>
        {PRIORITY_LIST.map((p) => {
          const isSelected = activePriority === p;
          const count = allActiveNotes.filter((n) => getPriority(n) === p).length;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectPriority(isSelected ? null : p)}
              className={`px-3 py-1 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                isSelected
                  ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {PRIORITY_LABEL[p]} <span className="font-medium tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Hàng nút phân loại theo tag */}
      {tagStats.length > 0 && (
        <div className="-mt-2 flex flex-wrap items-center gap-2" aria-label="Lọc theo tag">
          <span className="text-[13px] font-semibold text-slate-600 mr-1">
            Tag
          </span>
          {tagStats.slice(0, 10).map(({ tag, count }) => {
            const isSelected = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTag(isSelected ? null : tag)}
                className={`px-3 py-1 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  isSelected
                    ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                #{tag} <span className="font-medium tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Thanh tiêu đề danh sách và sắp xếp */}
      <div ref={listTopRef} className="flex flex-wrap items-center justify-between gap-2 -mb-2 scroll-mt-4">
        <h2 className="text-[17px] font-bold text-[#111827]">
          {getSectionLabel()}
        </h2>

        <div className="flex flex-wrap items-center gap-3 text-[13px] text-slate-600">
          {notes.length > 0 && (
            <button
              type="button"
              onClick={() => openMindMap({ topic: getSectionLabel(), ids: notes.map((n) => n.id) })}
              title="AI chia ý trong các ghi chú đang hiện thành sơ đồ tư duy"
              className="inline-flex items-center gap-1.5 h-[34px] px-2.5 rounded-[10px] border border-slate-200/90 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-[#2B5BC7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
            >
              <Network className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sơ đồ tư duy</span>
            </button>
          )}
          <div role="group" aria-label="Cách xem ghi chú" className="inline-flex p-0.5 rounded-[10px] bg-slate-100 border border-slate-200/90">
            {([
              ['list', 'Danh sách', LayoutGrid],
              ['board', 'Bảng', Columns3],
            ] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  view === mode ? 'bg-white text-[#111827] shadow-sm' : 'text-slate-600 hover:text-[#111827]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="relative inline-flex items-center">
            <label htmlFor="note-sort-select" className="sr-only">
              Sắp xếp ghi chú
            </label>
            <select
              id="note-sort-select"
              value={sortOrder}
              onChange={(e) => onSortChange(e.target.value as SortOrder)}
              className="appearance-none bg-transparent pr-5 py-1 font-medium text-slate-700 hover:text-[#111827] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded-md cursor-pointer"
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-500 absolute right-0.5 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <span className="font-semibold text-slate-700 tabular-nums">
            {formattedCount} ghi chú
            {view === 'list' && totalPages > 1 && ` · trang ${currentPage}/${totalPages}`}
          </span>
        </div>
      </div>

      {/* Lưới thẻ ghi chú hoặc thông báo không tìm thấy */}
      {notes.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-slate-200/90 py-12 px-6 text-center flex flex-col items-center gap-3">
          <p className="text-[15px] font-medium text-slate-600">
            Không tìm thấy ghi chú phù hợp.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-4 py-2 rounded-[12px] bg-[#EAF0FC] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
            >
              Xem tất cả ghi chú
            </button>
          )}
        </div>
      ) : view === 'board' ? (
        <NoteBoard notes={notes} onViewDetail={onViewDetail} onChangeProgress={onChangeProgress} onAddWithProgress={onAddWithProgress} />
      ) : (
        <div className="grid grid-cols-1 min-[900px]:grid-cols-3 gap-5">
          {pageNotes.map((note) => (
            <NoteCard
              key={note.id}
              ngay={note.ngay}
              gio={note.gio}
              tieuDe={note.tieuDe}
              noiDung={note.noiDung}
              monHoc={note.monHoc}
              quanTrong={note.quanTrong}
              tags={note.tags}
              uuTien={getPriority(note)}
              tasks={note.viecCanLam}
              tienDo={getProgress(note)}
              hanNop={note.hanNop}
              onChangeProgress={onChangeProgress}
              onSelectPriority={(p) => { onSelectPriority(p); listTopRef.current?.scrollIntoView({ block: 'start' }); }}
              onSelectTag={(t) => { onSelectTag(t); listTopRef.current?.scrollIntoView({ block: 'start' }); }}
              note={note}
              onEdit={onEditNote}
              onDelete={onDeleteNote}
              onViewDetail={onViewDetail}
            />
          ))}
        </div>
      )}

      {/* Chuyển trang: Trang trước, trang đang mở (3/4), Trang sau */}
      {view === 'list' && totalPages > 1 && (
        <nav aria-label="Chuyển trang danh sách ghi chú" className="flex flex-wrap items-center justify-center gap-2 -mt-1">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="inline-flex items-center gap-1 h-[38px] px-3 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 disabled:opacity-45 disabled:cursor-default cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Trang trước</span>
          </button>
          <span
            aria-current="page"
            aria-label={`Trang ${currentPage} trên ${totalPages}`}
            className="h-[38px] min-w-[56px] px-3 inline-flex items-center justify-center rounded-[10px] bg-[#3B6FE0] text-white text-[13px] font-semibold tabular-nums"
          >
            {currentPage}/{totalPages}
          </span>
          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="inline-flex items-center gap-1 h-[38px] px-3 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 disabled:opacity-45 disabled:cursor-default cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <span>Trang sau</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </nav>
      )}

      {/* Khối thống kê theo môn học */}
      <section aria-labelledby="stats-heading" className="pt-1">
        <h2
          id="stats-heading"
          className="text-[17px] font-bold text-[#111827] mb-3"
        >
          Thống kê theo môn học và nhóm
        </h2>
        <div className="rounded-[12px] border border-slate-200/90 bg-slate-200/80 grid grid-cols-1 min-[700px]:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-px overflow-hidden">
          {SUBJECT_LIST.map((subject) => {
            const subjectNotes = allActiveNotes.filter(
              (n) => n.monHoc === subject.code
            );
            const totalCount = subjectNotes.length;
            const importantCount = subjectNotes.filter(
              (n) => n.quanTrong
            ).length;

            return (
              <div key={subject.code} className="bg-white px-5 py-4 flex flex-col gap-1">
                <span
                  className="text-[13px] font-bold"
                  style={{ color: subject.accentColor }}
                >
                  {subject.kind === 'khac' ? subject.name : `${subject.code} · ${subject.name}`}
                </span>
                <p className="text-[14px] font-medium text-[#111827] tabular-nums">
                  {totalCount} ghi chú
                  {importantCount > 0 ? ` · ${importantCount} quan trọng` : ''}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
