import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Columns3, Plus } from 'lucide-react';
import {
  Note,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  PROGRESS_STYLE,
  Progress,
  SUBJECT_LIST,
  getProgress,
  subjectOf,
} from '../types/note';
import { formatDateToDisplay, getTodayIsoDate } from '../utils/storage';
import { ReminderPanel } from './ReminderPanel';

/**
 * Thành phần Planner (Màn hình Lịch và Kế hoạch): hai cách nhìn cùng một dữ liệu ghi chú.
 * - Lịch tháng: mỗi ô ngày hiện các ghi chú của ngày đó, màu theo môn học.
 * - Kế hoạch tuần: bảy cột ngày; kéo thẻ sang cột khác để đổi ngày của ghi chú, đổi tiến độ ngay trên thẻ.
 * Không có dữ liệu riêng: mọi thay đổi ở đây là thay đổi trên ghi chú, nên luôn đồng bộ với danh sách.
 */

interface PlannerProps {
  notes: Note[];
  onBack: () => void;
  onOpenDetail: (note: Note) => void;
  onAddOnDate: (isoDate: string) => void;
  onUpdate: (id: string, patch: Partial<Note>) => void;
}

const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function parse(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function mondayOf(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7));
  return copy;
}
function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export const Planner: React.FC<PlannerProps> = ({ notes, onBack, onOpenDetail, onAddOnDate, onUpdate }) => {
  const todayIso = getTodayIsoDate();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState<Date>(() => parse(todayIso));
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const note of notes) {
      if (note.luuTru) continue;
      const list = map.get(note.ngay) ?? [];
      list.push(note);
      map.set(note.ngay, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.gio.localeCompare(b.gio));
    return map;
  }, [notes]);

  // Hạn nộp chưa xong, xếp theo ngày đến hạn
  const dueByDay = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const note of notes) {
      if (note.luuTru || !note.hanNop || getProgress(note) === 'xong') continue;
      const day = note.hanNop.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), note]);
    }
    return map;
  }, [notes]);

  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = mondayOf(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursor]);

  const weekDays = useMemo(() => {
    const start = mondayOf(cursor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursor]);

  const move = (step: number) => {
    setCursor((prev) =>
      view === 'month' ? new Date(prev.getFullYear(), prev.getMonth() + step, 1) : addDays(prev, step * 7)
    );
  };

  const goToday = () => {
    setCursor(parse(todayIso));
    setSelectedDay(todayIso);
  };

  const rangeNotes = (view === 'month'
    ? monthCells.filter((d) => d.getMonth() === cursor.getMonth())
    : weekDays
  ).flatMap((d) => byDay.get(iso(d)) ?? []);
  const rangeDone = rangeNotes.filter((n) => getProgress(n) === 'xong').length;
  const rangeDoing = rangeNotes.filter((n) => getProgress(n) === 'dang').length;

  const title =
    view === 'month'
      ? `Tháng ${cursor.getMonth() + 1}/${cursor.getFullYear()}`
      : `Tuần ${formatDateToDisplay(iso(weekDays[0]))} – ${formatDateToDisplay(iso(weekDays[6]))}`;

  const selectedNotes = byDay.get(selectedDay) ?? [];

  const handleDrop = (e: React.DragEvent, dayIso: string) => {
    e.preventDefault();
    setDragOverDay(null);
    const id = e.dataTransfer.getData('text/plain');
    const note = notes.find((n) => n.id === id);
    if (note && note.ngay !== dayIso) onUpdate(id, { ngay: dayIso });
  };

  const progressSelect = (note: Note) => (
    <select
      value={getProgress(note)}
      onChange={(e) => onUpdate(note.id, { tienDo: e.target.value as Progress })}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Tiến độ của ghi chú ${note.tieuDe || 'không tiêu đề'}`}
      className={`h-[24px] pl-1.5 pr-0.5 rounded-full border text-[11px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${PROGRESS_STYLE[getProgress(note)]}`}
    >
      {PROGRESS_LIST.map((p) => (
        <option key={p} value={p}>
          {PROGRESS_LABEL[p]}
        </option>
      ))}
    </select>
  );

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B5BC7] hover:underline mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Về danh sách ghi chú</span>
        </button>
        <h1 className="text-[26px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">
          Lịch và kế hoạch
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          Ghi chú xếp theo ngày. Kéo thẻ sang ngày khác để đổi ngày; mọi thay đổi ở đây cũng là thay đổi trên ghi chú.
        </p>
      </div>

      <ReminderPanel notes={notes} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={view === 'month' ? 'Tháng trước' : 'Tuần trước'}
            className="w-[38px] h-[38px] inline-flex items-center justify-center rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <h2 className="min-w-[230px] text-center text-[17px] font-bold text-[#111827] tabular-nums" aria-live="polite">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label={view === 'month' ? 'Tháng sau' : 'Tuần sau'}
            className="w-[38px] h-[38px] inline-flex items-center justify-center rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="h-[38px] px-3.5 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            Hôm nay
          </button>
        </div>

        <div className="flex items-center gap-3">
          <p className="text-[13px] text-slate-600 tabular-nums">
            {rangeNotes.length} ghi chú · {rangeDoing} đang làm · {rangeDone} đã xong
          </p>
          <div className="inline-flex rounded-[10px] border border-slate-200 bg-white p-0.5" role="group" aria-label="Kiểu xem">
            {(
              [
                ['month', 'Lịch tháng', CalendarDays],
                ['week', 'Kế hoạch tuần', Columns3],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={`h-[34px] px-3 rounded-[8px] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  view === key ? 'bg-[#EAF0FC] text-[#2B5BC7]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === 'month' ? (
        <div className="grid grid-cols-1 min-[1100px]:grid-cols-[1fr_300px] gap-5 items-start">
          <div className="bg-white rounded-[12px] border border-slate-200/90 overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-[#F8F9FC]">
              {WEEKDAYS.map((d) => (
                <div key={d} className="px-2 py-2 text-[11.5px] font-bold tracking-wider text-slate-500 uppercase text-center">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((date) => {
                const dayIso = iso(date);
                const inMonth = date.getMonth() === cursor.getMonth();
                const list = byDay.get(dayIso) ?? [];
                const isToday = dayIso === todayIso;
                const isSelected = dayIso === selectedDay;
                return (
                  <button
                    key={dayIso}
                    type="button"
                    onClick={() => setSelectedDay(dayIso)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverDay(dayIso);
                    }}
                    onDragLeave={() => setDragOverDay((d) => (d === dayIso ? null : d))}
                    onDrop={(e) => handleDrop(e, dayIso)}
                    aria-pressed={isSelected}
                    aria-label={`${formatDateToDisplay(dayIso)}, ${list.length} ghi chú`}
                    className={`min-h-[96px] p-1.5 border-b border-r border-slate-100 text-left flex flex-col gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B6FE0] ${
                      isSelected ? 'bg-[#EEF3FD]' : dragOverDay === dayIso ? 'bg-emerald-50' : inMonth ? 'bg-white hover:bg-slate-50' : 'bg-[#FAFBFD]'
                    }`}
                  >
                    <span
                      className={`self-start min-w-[24px] h-[24px] px-1 inline-flex items-center justify-center rounded-full text-[12.5px] font-semibold tabular-nums ${
                        isToday ? 'bg-[#3B6FE0] text-white' : inMonth ? 'text-[#111827]' : 'text-slate-400'
                      }`}
                    >
                      {date.getDate()}
                    </span>
                    {list.slice(0, 3).map((note) => (
                      <span
                        key={note.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', note.id)}
                        className={`block w-full truncate rounded-[5px] pl-1.5 pr-1 py-0.5 text-[11px] font-medium border-l-[3px] ${
                          getProgress(note) === 'xong' ? 'line-through text-slate-400 bg-slate-50' : 'text-slate-700'
                        }`}
                        style={{
                          borderLeftColor: subjectOf(note.monHoc).accentColor,
                          backgroundColor: getProgress(note) === 'xong' ? undefined : subjectOf(note.monHoc).badgeBg,
                        }}
                        title={note.tieuDe}
                      >
                        {note.tieuDe || 'Ghi chú không tiêu đề'}
                      </span>
                    ))}
                    {list.length > 3 && (
                      <span className="text-[11px] font-semibold text-slate-500">+{list.length - 3} nữa</span>
                    )}
                    {(dueByDay.get(dayIso) ?? []).slice(0, 2).map((note) => (
                      <span
                        key={`han-${note.id}`}
                        className="block w-full truncate rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold border border-dashed border-red-200 bg-red-50 text-red-700"
                        title={`Hạn nộp: ${note.tieuDe}`}
                      >
                        Hạn: {note.tieuDe || 'Ghi chú'}
                      </span>
                    ))}
                  </button>
                );
              })}
            </div>
          </div>

          <aside aria-label="Ghi chú của ngày đang chọn" className="bg-white rounded-[12px] border border-slate-200/90 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[#111827] tabular-nums">{formatDateToDisplay(selectedDay)}</h3>
              <button
                type="button"
                onClick={() => onAddOnDate(selectedDay)}
                className="inline-flex items-center gap-1 px-3 h-[32px] rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm ghi chú</span>
              </button>
            </div>
            {selectedNotes.length === 0 ? (
              <p className="text-[13.5px] text-slate-500">Ngày này chưa có ghi chú. Bấm Thêm ghi chú để lên kế hoạch.</p>
            ) : (
              selectedNotes.map((note) => (
                <div key={note.id} className="rounded-[10px] border border-slate-200 p-3 flex flex-col gap-1.5" style={{ borderLeft: `4px solid ${subjectOf(note.monHoc).accentColor}` }}>
                  <div className="flex items-center justify-between gap-2 text-[12px] text-slate-500 tabular-nums">
                    <span>{note.gio} · {note.monHoc}</span>
                    {progressSelect(note)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(note)}
                    className="text-left text-[13.5px] font-semibold text-[#111827] hover:text-[#2B5BC7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
                  >
                    {note.tieuDe || 'Ghi chú không tiêu đề'}
                  </button>
                  <p className="text-[12.5px] text-slate-600 line-clamp-2">{note.noiDung}</p>
                </div>
              ))
            )}
          </aside>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[900px]:grid-cols-7 gap-2.5 items-start">
          {weekDays.map((date, index) => {
            const dayIso = iso(date);
            const list = byDay.get(dayIso) ?? [];
            const isToday = dayIso === todayIso;
            return (
              <section
                key={dayIso}
                aria-label={`${WEEKDAYS[index]} ${formatDateToDisplay(dayIso)}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverDay(dayIso);
                }}
                onDragLeave={() => setDragOverDay((d) => (d === dayIso ? null : d))}
                onDrop={(e) => handleDrop(e, dayIso)}
                className={`rounded-[12px] border min-h-[320px] flex flex-col ${
                  dragOverDay === dayIso ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200/90 bg-white'
                }`}
              >
                <header className={`px-2.5 py-2 border-b border-slate-100 flex items-center justify-between gap-1 rounded-t-[12px] ${isToday ? 'bg-[#EEF3FD]' : 'bg-[#F8F9FC]'}`}>
                  <div>
                    <p className={`text-[11.5px] font-bold tracking-wider uppercase ${isToday ? 'text-[#2B5BC7]' : 'text-slate-500'}`}>{WEEKDAYS[index]}</p>
                    <p className="text-[13px] font-semibold text-[#111827] tabular-nums">
                      {String(date.getDate()).padStart(2, '0')}/{String(date.getMonth() + 1).padStart(2, '0')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddOnDate(dayIso)}
                    aria-label={`Thêm ghi chú ngày ${formatDateToDisplay(dayIso)}`}
                    className="w-[28px] h-[28px] inline-flex items-center justify-center rounded-[8px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </header>
                <div className="p-2 flex flex-col gap-2 flex-1">
                  {(dueByDay.get(dayIso) ?? []).map((note) => (
                    <button
                      key={`han-${note.id}`}
                      type="button"
                      onClick={() => onOpenDetail(note)}
                      className="text-left rounded-[9px] border border-dashed border-red-200 bg-red-50 text-red-700 px-2 py-1.5 text-[12px] font-semibold leading-snug cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      Hạn {note.hanNop!.slice(11, 16)}: {note.tieuDe || 'Ghi chú'}
                    </button>
                  ))}
                  {list.length === 0 && (dueByDay.get(dayIso) ?? []).length === 0 && (
                    <p className="text-[12px] text-slate-400 px-0.5">Trống</p>
                  )}
                  {list.map((note) => (
                    <article
                      key={note.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', note.id)}
                      className="rounded-[9px] border border-slate-200 bg-white p-2 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                      style={{ borderTop: `3px solid ${subjectOf(note.monHoc).accentColor}` }}
                    >
                      <span className="text-[11px] text-slate-500 tabular-nums">{note.gio} · {note.monHoc}</span>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(note)}
                        className={`text-left text-[12.5px] font-semibold leading-snug cursor-pointer hover:text-[#2B5BC7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded ${
                          getProgress(note) === 'xong' ? 'line-through text-slate-400' : 'text-[#111827]'
                        }`}
                      >
                        {note.tieuDe || 'Ghi chú không tiêu đề'}
                      </button>
                      {progressSelect(note)}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px] text-slate-600">
        {SUBJECT_LIST.map((s) => (
          <span key={s.code} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.accentColor }} />
            {s.code} · {s.name}
          </span>
        ))}
        <span className="text-slate-400">Ghi chú đã xong hiện gạch ngang.</span>
      </div>
    </div>
  );
};
