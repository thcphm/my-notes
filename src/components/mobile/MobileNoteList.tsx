import React, { useEffect, useState } from 'react';
import { ChevronDown, Network, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import {
  CategoryFilter,
  Note,
  PRIORITY_LABEL,
  PRIORITY_LIST,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  Priority,
  Progress,
  SUBJECT_LIST,
  SortOrder,
  SubjectCode,
  getProgress,
  subjectOf,
} from '../../types/note';
import { formatDateToDisplay } from '../../utils/storage';
import type { TagStat } from '../CategoryManager';
import type { DraftNote } from '../ChatAssistant';
import { openMindMap } from '../MindMap';
import { VoiceNote } from '../VoiceNote';
import { MobileNoteRow } from './MobileNoteRow';

/**
 * Màn Ghi chú trên điện thoại: tìm kiếm, chọn môn bằng hàng chip, lọc chi tiết trong tấm trượt từ dưới lên.
 * Khi chưa lọc theo tiến độ, ghi chú được chia thành Đang làm, Chưa làm và Đã xong (Đã xong thu gọn).
 */

const CATEGORY_LABEL: Record<CategoryFilter, string> = {
  all: 'Tất cả',
  today: 'Hôm nay',
  last5: '5 ngày qua',
  important: 'Quan trọng',
  archived: 'Lưu trữ',
};

interface MobileNoteListProps {
  notes: Note[];
  totalActive: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeCategory: CategoryFilter | null;
  onSelectCategory: (category: CategoryFilter) => void;
  activeSubject: SubjectCode | null;
  onSelectSubject: (code: SubjectCode | null) => void;
  activeProgress: Progress | null;
  onSelectProgress: (p: Progress | null) => void;
  activePriority: Priority | null;
  onSelectPriority: (p: Priority | null) => void;
  activeTag: string | null;
  onSelectTag: (tag: string | null) => void;
  activeDay: string | null;
  onSelectDay: (day: string | null) => void;
  tagStats: TagStat[];
  sortOrder: SortOrder;
  onSortChange: (order: SortOrder) => void;
  onOpenDetail: (note: Note) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
  onVoiceSave: (draft: DraftNote) => void;
  onReset: () => void;
}

export const MobileNoteList: React.FC<MobileNoteListProps> = (p) => {
  const [sheet, setSheet] = useState(false);
  const [showDone, setShowDone] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  // Các bộ lọc đang bật, hiện thành chip có nút bỏ
  const active: { key: string; label: string; clear: () => void }[] = [];
  if (p.activeCategory && p.activeCategory !== 'all')
    active.push({ key: 'cat', label: CATEGORY_LABEL[p.activeCategory], clear: () => p.onSelectCategory('all') });
  if (p.activeProgress) active.push({ key: 'prog', label: PROGRESS_LABEL[p.activeProgress], clear: () => p.onSelectProgress(null) });
  if (p.activePriority)
    active.push({ key: 'pri', label: `Ưu tiên ${PRIORITY_LABEL[p.activePriority].toLowerCase()}`, clear: () => p.onSelectPriority(null) });
  if (p.activeTag) active.push({ key: 'tag', label: `#${p.activeTag}`, clear: () => p.onSelectTag(null) });
  if (p.activeDay) active.push({ key: 'day', label: `Ngày ${formatDateToDisplay(p.activeDay)}`, clear: () => p.onSelectDay(null) });
  if (p.sortOrder === 'oldest') active.push({ key: 'sort', label: 'Cũ nhất trước', clear: () => p.onSortChange('newest') });

  const title = p.activeSubject ? subjectOf(p.activeSubject).name : p.activeCategory === 'archived' ? 'Lưu trữ' : 'Ghi chú';

  const groups: { key: Progress; notes: Note[] }[] = p.activeProgress
    ? [{ key: p.activeProgress, notes: p.notes }]
    : (['dang', 'chua', 'xong'] as Progress[]).map((key) => ({ key, notes: p.notes.filter((n) => getProgress(n) === key) }));

  const rowList = (list: Note[]) => (
    <ul className="m-card overflow-hidden">
      {list.map((n) => (
        <MobileNoteRow key={n.id} note={n} onOpen={p.onOpenDetail} onChangeProgress={p.onChangeProgress} />
      ))}
    </ul>
  );

  const pill = (on: boolean, label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" aria-pressed={on} onClick={onClick} className="m-chip">
      {label}
    </button>
  );

  return (
    <div className="m-screen pt-4">
      <div className="px-4 flex items-baseline justify-between gap-2">
        <h1 className="m-title truncate">{title}</h1>
        <span className="text-[13px] m-muted tabular-nums flex-none">{p.notes.length} ghi chú</span>
      </div>

      <div className="px-4 mt-3 flex items-center gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Tìm ghi chú</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 m-faint" aria-hidden="true" />
          <input
            type="search"
            value={p.searchQuery}
            onChange={(e) => p.onSearchChange(e.target.value)}
            placeholder="Tìm tiêu đề, nội dung, #tag"
            className="m-input"
          />
        </label>
        <div className="m-voice">
          <VoiceNote onSave={p.onVoiceSave} />
        </div>
        <button
          type="button"
          onClick={() => setSheet(true)}
          aria-label={`Bộ lọc${active.length ? `, đang bật ${active.length}` : ''}`}
          className={`m-iconbtn ${active.length ? 'is-on' : ''}`}
        >
          <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
          {active.length > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold inline-flex items-center justify-center"
              style={{ background: 'var(--m-danger)', color: '#fff' }}
            >
              {active.length}
            </span>
          )}
        </button>
      </div>

      <div className="m-hscroll mt-3" role="group" aria-label="Chọn môn học">
        {pill(p.activeSubject === null && p.activeCategory !== 'archived', 'Tất cả môn', () => p.onSelectSubject(null))}
        {SUBJECT_LIST.map((s) => (
          <button
            key={s.code}
            type="button"
            aria-pressed={p.activeSubject === s.code}
            onClick={() => p.onSelectSubject(p.activeSubject === s.code ? null : s.code)}
            className="m-chip"
          >
            <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: s.accentColor }} />
            {s.code}
          </button>
        ))}
      </div>

      {active.length > 0 && (
        <div className="px-4 mt-2.5 flex flex-wrap gap-1.5">
          {active.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={f.clear}
              aria-label={`Bỏ lọc ${f.label}`}
              className="h-7 pl-2.5 pr-1.5 rounded-full inline-flex items-center gap-1 text-[12.5px] font-medium cursor-pointer"
              style={{ background: 'var(--m-accent-bg)', color: 'var(--m-accent)' }}
            >
              {f.label}
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {p.searchQuery.trim() && (
        <div className="px-4 mt-3">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('copilot:ask', { detail: { text: p.searchQuery } }))}
            className="w-full m-card px-3.5 py-2.5 flex items-center gap-2 text-left text-[13.5px] cursor-pointer"
          >
            <Sparkles className="w-4 h-4 m-accent flex-none" aria-hidden="true" />
            <span className="min-w-0 truncate">
              Hỏi trợ lý: <span className="font-semibold">{p.searchQuery.trim()}</span>
            </span>
          </button>
        </div>
      )}

      <div className="px-4 mt-4 flex flex-col gap-5">
        {p.notes.length === 0 ? (
          <div className="m-card p-5 text-center">
            <p className="text-[15px] font-semibold">Không có ghi chú nào khớp</p>
            <p className="mt-1 text-[13.5px] m-muted">
              {p.totalActive === 0 ? 'Bấm nút cộng ở dưới để viết ghi chú đầu tiên.' : 'Thử bỏ bớt bộ lọc hoặc đổi từ khóa.'}
            </p>
            {(active.length > 0 || p.searchQuery || p.activeSubject) && (
              <button type="button" onClick={p.onReset} className="mt-3 m-primary h-10 px-4 text-[14px]">
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          groups
            .filter((g) => g.notes.length > 0)
            .map((g) => {
              const collapsed = !p.activeProgress && g.key === 'xong' && !showDone;
              return (
                <section key={g.key} aria-label={PROGRESS_LABEL[g.key]}>
                  {p.activeProgress ? null : g.key === 'xong' ? (
                    <button
                      type="button"
                      onClick={() => setShowDone((v) => !v)}
                      aria-expanded={!collapsed}
                      className="m-section mb-2 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {PROGRESS_LABEL[g.key]} ({g.notes.length})
                      <ChevronDown className={`w-4 h-4 ${collapsed ? '-rotate-90' : ''}`} aria-hidden="true" />
                    </button>
                  ) : (
                    <h2 className="m-section mb-2">
                      {PROGRESS_LABEL[g.key]} ({g.notes.length})
                    </h2>
                  )}
                  {!collapsed && rowList(g.notes)}
                </section>
              );
            })
        )}
        {p.notes.length > 1 && (
          <button
            type="button"
            onClick={() => openMindMap({ topic: title, ids: p.notes.map((n) => n.id) })}
            className="self-center h-10 px-4 rounded-[12px] inline-flex items-center gap-2 text-[13.5px] font-semibold cursor-pointer"
            style={{ background: 'var(--m-soft)' }}
          >
            <Network className="w-4 h-4" aria-hidden="true" />
            Sơ đồ tư duy {p.notes.length} ghi chú này
          </button>
        )}
      </div>

      {sheet && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end" role="dialog" aria-modal="true" aria-labelledby="m-filter-title">
          <button type="button" aria-label="Đóng bộ lọc" className="absolute inset-0 bg-black/40 cursor-default" onClick={() => setSheet(false)} />
          <div className="m-sheet relative max-h-[82dvh] overflow-y-auto px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
            <div aria-hidden="true" className="mx-auto w-10 h-1 rounded-full mb-3" style={{ background: 'var(--m-line)' }} />
            <div className="flex items-center justify-between">
              <h2 id="m-filter-title" className="text-[17px] font-bold">
                Bộ lọc
              </h2>
              <button type="button" onClick={p.onReset} className="text-[13.5px] font-semibold m-accent cursor-pointer">
                Xóa tất cả
              </button>
            </div>

            {(
              [
                ['Danh mục', (['all', 'today', 'last5', 'important', 'archived'] as CategoryFilter[]).map((c) =>
                  pill((p.activeCategory ?? 'all') === c && !p.activeSubject, CATEGORY_LABEL[c], () => p.onSelectCategory(c), c)
                )],
                ['Tiến độ', PROGRESS_LIST.map((g) =>
                  pill(p.activeProgress === g, PROGRESS_LABEL[g], () => p.onSelectProgress(p.activeProgress === g ? null : g), g)
                )],
                ['Ưu tiên', PRIORITY_LIST.map((g) =>
                  pill(p.activePriority === g, PRIORITY_LABEL[g], () => p.onSelectPriority(p.activePriority === g ? null : g), g)
                )],
                ['Tag', p.tagStats.filter((t) => t.count > 0).slice(0, 12).map((t) =>
                  pill(p.activeTag === t.tag, `#${t.tag} (${t.count})`, () => p.onSelectTag(p.activeTag === t.tag ? null : t.tag), t.tag)
                )],
                ['Sắp xếp', [
                  pill(p.sortOrder === 'newest', 'Mới nhất trước', () => p.onSortChange('newest'), 'newest'),
                  pill(p.sortOrder === 'oldest', 'Cũ nhất trước', () => p.onSortChange('oldest'), 'oldest'),
                ]],
              ] as [string, React.ReactNode[]][]
            )
              .filter(([, items]) => items.length > 0)
              .map(([label, items]) => (
                <fieldset key={label} className="mt-4">
                  <legend className="m-section mb-2">{label}</legend>
                  <div className="flex flex-wrap gap-2">{items}</div>
                </fieldset>
              ))}

            <button type="button" onClick={() => setSheet(false)} className="mt-6 w-full h-12 m-primary text-[15px]">
              Xem {p.notes.length} ghi chú
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
