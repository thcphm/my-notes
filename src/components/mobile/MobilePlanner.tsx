import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Note, Progress, getProgress, subjectOf } from '../../types/note';
import { getTodayIsoDate } from '../../utils/storage';
import { ReminderPanel } from '../ReminderPanel';
import { MobileNoteRow } from './MobileNoteRow';

/**
 * Màn Lịch trên điện thoại: lịch tháng gọn, mỗi ngày có chấm cho ghi chú và chấm đỏ cho hạn nộp.
 * Chạm một ngày để xem hạn nộp và ghi chú của ngày đó, thêm ghi chú vào đúng ngày.
 * Phần cài đặt nhắc hạn dùng chung với máy tính.
 */

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAY_LONG = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parse(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d);
}

interface MobilePlannerProps {
  notes: Note[];
  onOpenDetail: (note: Note) => void;
  onAddOnDate: (isoDate: string) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
}

export const MobilePlanner: React.FC<MobilePlannerProps> = ({ notes, onOpenDetail, onAddOnDate, onChangeProgress }) => {
  const todayIso = getTodayIsoDate();
  const [month, setMonth] = useState(() => {
    const t = parse(todayIso);
    return new Date(t.getFullYear(), t.getMonth(), 1);
  });
  const [selected, setSelected] = useState(todayIso);

  const { byDay, dueByDay } = useMemo(() => {
    const byDay = new Map<string, Note[]>();
    const dueByDay = new Map<string, Note[]>();
    for (const n of notes) {
      if (n.luuTru) continue;
      byDay.set(n.ngay, [...(byDay.get(n.ngay) ?? []), n]);
      if (n.hanNop && getProgress(n) !== 'xong') {
        const day = n.hanNop.slice(0, 10);
        dueByDay.set(day, [...(dueByDay.get(day) ?? []), n]);
      }
    }
    for (const list of byDay.values()) list.sort((a, b) => a.gio.localeCompare(b.gio));
    for (const list of dueByDay.values()) list.sort((a, b) => a.hanNop!.localeCompare(b.hanNop!));
    return { byDay, dueByDay };
  }, [notes]);

  const cells = useMemo(() => {
    const lead = (month.getDay() + 6) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const list: (Date | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d += 1) list.push(new Date(month.getFullYear(), month.getMonth(), d));
    while (list.length % 7) list.push(null);
    return list;
  }, [month]);

  const move = (step: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + step, 1));
  const goToday = () => {
    const t = parse(todayIso);
    setMonth(new Date(t.getFullYear(), t.getMonth(), 1));
    setSelected(todayIso);
  };

  const sel = parse(selected);
  const dayNotes = byDay.get(selected) ?? [];
  const dayDue = dueByDay.get(selected) ?? [];
  const inThisMonth = month.getFullYear() === parse(todayIso).getFullYear() && month.getMonth() === parse(todayIso).getMonth();

  return (
    <div className="m-screen pt-4">
      <div className="px-4 flex items-center justify-between gap-2">
        <h1 className="m-title">
          Tháng {month.getMonth() + 1}/{month.getFullYear()}
        </h1>
        <div className="flex items-center gap-1.5">
          {!inThisMonth && (
            <button type="button" onClick={goToday} className="h-9 px-3 rounded-[10px] text-[13px] font-semibold m-accent cursor-pointer">
              Hôm nay
            </button>
          )}
          <button type="button" onClick={() => move(-1)} aria-label="Tháng trước" className="m-iconbtn !w-9 !h-9">
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => move(1)} aria-label="Tháng sau" className="m-iconbtn !w-9 !h-9">
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mx-4 mt-3 m-card p-2">
        <div className="grid grid-cols-7 text-center text-[11.5px] font-semibold m-faint pb-1" aria-hidden="true">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7" role="grid" aria-label={`Lịch tháng ${month.getMonth() + 1}`}>
          {cells.map((d, i) => {
            if (!d) return <span key={`e${i}`} />;
            const key = iso(d);
            const isSel = key === selected;
            const isToday = key === todayIso;
            const count = byDay.get(key)?.length ?? 0;
            const due = dueByDay.get(key)?.length ?? 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-pressed={isSel}
                aria-label={`${d.getDate()}/${d.getMonth() + 1}${count ? `, ${count} ghi chú` : ''}${due ? `, ${due} hạn nộp` : ''}`}
                className="h-11 flex flex-col items-center justify-center gap-[3px] rounded-[10px] cursor-pointer"
                style={
                  isSel
                    ? { background: 'var(--m-sel-bg)', color: 'var(--m-sel-text)' }
                    : isToday
                      ? { background: 'var(--m-accent-bg)', color: 'var(--m-accent)' }
                      : undefined
                }
              >
                <span className={`text-[14px] tabular-nums ${isToday || isSel ? 'font-bold' : 'font-medium'}`}>{d.getDate()}</span>
                <span className="flex gap-[3px] h-[5px]" aria-hidden="true">
                  {count > 0 && <span className="w-[5px] h-[5px] rounded-full" style={{ background: isSel ? 'var(--m-sel-text)' : 'var(--m-accent)' }} />}
                  {due > 0 && <span className="w-[5px] h-[5px] rounded-full" style={{ background: 'var(--m-danger)' }} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4 mt-3 flex items-center gap-4 text-[12px] m-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-[6px] h-[6px] rounded-full" style={{ background: 'var(--m-accent)' }} /> Có ghi chú
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-[6px] h-[6px] rounded-full" style={{ background: 'var(--m-danger)' }} /> Hạn nộp
        </span>
      </div>

      <section aria-labelledby="m-day" className="px-4 mt-5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 id="m-day" className="text-[16px] font-bold">
            {selected === todayIso ? 'Hôm nay' : WEEKDAY_LONG[sel.getDay()]}, {sel.getDate()}/{sel.getMonth() + 1}
          </h2>
          <button
            type="button"
            onClick={() => onAddOnDate(selected)}
            className="h-9 px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13px] font-semibold cursor-pointer"
            style={{ background: 'var(--m-accent-bg)', color: 'var(--m-accent)' }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Thêm vào ngày này
          </button>
        </div>

        {dayDue.length > 0 && (
          <ul className="flex flex-col gap-2 mb-3">
            {dayDue.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => onOpenDetail(n)}
                  className="w-full m-card px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <span
                    className="px-2 py-1 rounded-[8px] text-[13px] font-bold tabular-nums"
                    style={{ color: 'var(--m-danger)', background: 'var(--m-danger-bg)' }}
                  >
                    {n.hanNop!.slice(11, 16)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold truncate">Hạn nộp: {n.tieuDe || 'Ghi chú không tiêu đề'}</span>
                    <span className="block text-[12.5px] font-semibold" style={{ color: subjectOf(n.monHoc).accentColor }}>
                      {n.monHoc}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {dayNotes.length > 0 ? (
          <ul className="m-card overflow-hidden">
            {dayNotes.map((n) => (
              <MobileNoteRow key={n.id} note={n} onOpen={onOpenDetail} onChangeProgress={onChangeProgress} />
            ))}
          </ul>
        ) : (
          dayDue.length === 0 && <p className="text-[14px] m-muted">Ngày này chưa có ghi chú hay hạn nộp.</p>
        )}
      </section>

      <div className="px-4 mt-6 m-reminder">
        <ReminderPanel notes={notes} />
      </div>
    </div>
  );
};
