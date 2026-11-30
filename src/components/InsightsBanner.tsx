import React, { useMemo } from 'react';
import { Note, getPriority, getProgress } from '../types/note';
import { dueInfo } from '../utils/deadline';
import { formatDateToDisplay } from '../utils/storage';

/**
 * Thành phần InsightsBanner: dải số liệu gọn ngay trên tiêu đề kho ghi chú.
 * - Tổng ghi chú đang dùng.
 * - Tỷ lệ hoàn thành việc cần làm (số việc đã tick trên tổng số việc trong các checklist).
 * - Nhắc việc ưu tiên Cao chưa xong có hạn nộp đã quá hoặc trong 7 ngày tới; bấm để mở ghi chú.
 * - Bộ lọc nhanh Ngày 1 đến Ngày 5: năm ngày gần nhất có ghi chú, Ngày 1 là ngày cũ nhất trong năm ngày đó.
 */

interface InsightsBannerProps {
  notes: Note[];
  activeDay: string | null;
  onSelectDay: (isoDate: string | null) => void;
  onOpenDetail: (note: Note) => void;
}

export const InsightsBanner: React.FC<InsightsBannerProps> = ({ notes, activeDay, onSelectDay, onOpenDetail }) => {
  const data = useMemo(() => {
    const active = notes.filter((n) => !n.luuTru);
    const tasks = active.flatMap((n) => n.viecCanLam ?? []);
    const done = tasks.filter((t) => t.done).length;
    const now = new Date();
    const urgent = active
      .filter((n) => getPriority(n) === 'cao' && getProgress(n) !== 'xong')
      .map((n) => ({ note: n, due: dueInfo(n.hanNop, false, now) }))
      .filter((x) => x.due && x.due.date.getTime() - now.getTime() <= 7 * 86400000)
      .sort((a, b) => a.due!.date.getTime() - b.due!.date.getTime());
    const highOpen = active.filter((n) => getPriority(n) === 'cao' && getProgress(n) !== 'xong').length;
    const counts = new Map<string, number>();
    for (const n of active) counts.set(n.ngay, (counts.get(n.ngay) ?? 0) + 1);
    const days = [...counts.keys()].sort().slice(-5).map((iso) => ({ iso, count: counts.get(iso)! }));
    return { total: active.length, archived: notes.length - active.length, tasks: tasks.length, done, urgent, highOpen, days };
  }, [notes]);

  const percent = data.tasks ? Math.round((data.done / data.tasks) * 100) : 0;
  const first = data.urgent[0];

  return (
    <section
      aria-label="Số liệu nhanh"
      className="bg-white rounded-[14px] border border-slate-200/90 grid grid-cols-2 min-[1150px]:grid-cols-[150px_200px_1fr_auto] gap-px bg-clip-padding overflow-hidden [&>*]:bg-white kpi-banner"
    >
      <div className="px-4 py-3 flex flex-col justify-center">
        <span className="text-[12.5px] text-slate-500">Tổng ghi chú</span>
        <span className="text-[24px] font-bold text-[#111827] tabular-nums leading-tight">{data.total}</span>
        <span className="text-[12px] text-slate-500">{data.archived ? `${data.archived} đã lưu trữ` : 'Không có lưu trữ'}</span>
      </div>

      <div className="px-4 py-3 flex flex-col justify-center gap-1">
        <span className="text-[12.5px] text-slate-500">Việc cần làm đã xong</span>
        {data.tasks ? (
          <>
            <span className="text-[16px] font-bold text-[#111827] tabular-nums">
              {data.done}/{data.tasks} việc xong <span className="text-[13px] font-semibold text-slate-500">({percent}%)</span>
            </span>
            <span className="h-[6px] rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
            </span>
          </>
        ) : (
          <span className="text-[13px] text-slate-600">Chưa có checklist nào<span className="hidden min-[700px]:inline">. Mở một ghi chú, bấm Việc cần làm</span>.</span>
        )}
      </div>

      <div className="px-4 py-3 flex flex-col justify-center gap-1 min-w-0 col-span-2 min-[1150px]:col-span-1">
        <span className="text-[12.5px] text-slate-500">Ưu tiên Cao sắp đến hạn</span>
        {first ? (
          <button
            type="button"
            onClick={() => onOpenDetail(first.note)}
            className="text-left min-w-0 rounded-[8px] -mx-1 px-1 hover:bg-red-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <span className="block text-[14px] font-semibold text-[#111827] truncate">{first.note.tieuDe || 'Ghi chú không tiêu đề'}</span>
            <span className={`block text-[12.5px] font-semibold ${first.due!.tone === 'late' ? 'text-red-600' : 'text-amber-700'}`}>
              {first.due!.text}
              {data.urgent.length > 1 && <span className="font-medium text-slate-500"> và {data.urgent.length - 1} việc khác</span>}
            </span>
          </button>
        ) : (
          <span className="text-[13px] text-slate-600">
            Không có việc ưu tiên Cao nào hết hạn trong 7 ngày tới
            {data.highOpen ? `; còn ${data.highOpen} ghi chú ưu tiên Cao chưa xong.` : '.'}
          </span>
        )}
      </div>

      <div className="px-4 py-3 flex flex-col justify-center gap-1.5 col-span-2 min-[1150px]:col-span-1 min-w-0">
        <span className="text-[12.5px] text-slate-500">Lọc nhanh theo ngày ghi chú</span>
        <div className="flex flex-nowrap min-[1150px]:flex-wrap gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5" role="group" aria-label="Lọc theo 5 ngày gần nhất có ghi chú">
          {data.days.map((d, i) => {
            const on = activeDay === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                aria-pressed={on}
                onClick={() => onSelectDay(on ? null : d.iso)}
                title={`${d.count} ghi chú ngày ${formatDateToDisplay(d.iso)}`}
                className={`shrink-0 h-[40px] px-2.5 rounded-[10px] text-left leading-tight cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  on ? 'bg-[#3B6FE0] text-white' : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="block text-[12px] font-bold">Ngày {i + 1}</span>
                <span className={`block text-[11px] tabular-nums ${on ? 'text-white/85' : 'text-slate-500'}`}>
                  {formatDateToDisplay(d.iso).slice(0, 5)}, {d.count} ghi chú
                </span>
              </button>
            );
          })}
          {activeDay && (
            <button
              type="button"
              onClick={() => onSelectDay(null)}
              className="h-[40px] px-2.5 rounded-[10px] text-[12px] font-semibold text-[#2B5BC7] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
            >
              Bỏ lọc
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
