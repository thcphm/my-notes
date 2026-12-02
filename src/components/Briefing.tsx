import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellOff, BellRing, RefreshCw, Sparkles } from 'lucide-react';
import { Note, PRIORITY_LABEL, PROGRESS_LABEL, getPriority, getProgress } from '../types/note';
import { DUE_STYLE, dueInfo } from '../utils/deadline';
import { formatDateToDisplay, getTodayIsoDate } from '../utils/storage';
import { REMINDER_OPTIONS } from '../core/reminder-core';
import { useReminderState } from '../utils/reminders';

/**
 * Thành phần Briefing (Bản tin hôm nay): hiện ngay khi mở ứng dụng.
 * - Ba con số của ngày: ghi chú hôm nay, đang làm, sắp đến hạn.
 * - Danh sách hạn nộp trong 7 ngày tới và các hạn đã quá.
 * - Một đoạn AI tóm việc nên làm hôm nay, tự lấy một lần mỗi ngày và nhớ lại trong ngày.
 * - Cho biết đang nhắc hạn trước bao lâu (cài đặt và thông báo nằm ở src/utils/reminders.ts, trang Lịch và kế hoạch).
 */

interface BriefingProps {
  notes: Note[];
  onOpenDetail: (note: Note) => void;
}

const CACHE_KEY = 'my_notes_briefing_v1';

/**
 * Gọi AI tóm việc hôm nay từ các ghi chú đang hoạt động; lưu kết quả để dùng lại trong ngày.
 * Dùng chung cho Bản tin (máy tính) và màn Hôm nay (điện thoại).
 */
export async function requestBriefing(active: Note[], today: string): Promise<{ text: string } | { error: string }> {
  try {
    const response = await fetch('/api/ai/briefing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homNay: formatDateToDisplay(today),
        notes: active
          .filter(
            (n) =>
              n.ngay === today ||
              getProgress(n) === 'dang' ||
              (n.hanNop && getProgress(n) !== 'xong') ||
              (getPriority(n) === 'cao' && getProgress(n) !== 'xong')
          )
          .slice(0, 40)
          .map((n) => ({
            tieuDe: n.tieuDe,
            monHoc: n.monHoc,
            ngay: formatDateToDisplay(n.ngay),
            uuTien: PRIORITY_LABEL[getPriority(n)],
            tienDo: PROGRESS_LABEL[getProgress(n)],
            hanNop: n.hanNop ? dueInfo(n.hanNop, false)?.text : null,
            viecChuaXong: (n.viecCanLam ?? []).filter((t) => !t.done).map((t) => t.text),
          })),
      }),
    });
    const json = await response.json();
    if (!response.ok || typeof json?.briefing !== 'string') {
      // Trên điện thoại chưa nhập khóa Gemini thì báo rõ chỗ nhập khóa
      return { error: typeof json?.error === 'string' && json.error.includes('khóa') ? json.error : 'Chưa gọi được AI, thử lại sau.' };
    }
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ date: today, text: json.briefing }));
    } catch {
      // Bỏ qua lỗi localStorage
    }
    return { text: json.briefing };
  } catch {
    return { error: 'Chưa gọi được AI, thử lại sau.' };
  }
}

export function readCache(today: string): string | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return raw && raw.date === today && typeof raw.text === 'string' ? raw.text : null;
  } catch {
    return null;
  }
}

export const Briefing: React.FC<BriefingProps> = ({ notes, onOpenDetail }) => {
  const today = getTodayIsoDate();
  const [text, setText] = useState<string | null>(() => readCache(today));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reminders = useReminderState();
  const requested = useRef(false);

  const data = useMemo(() => {
    const now = new Date();
    const active = notes.filter((n) => !n.luuTru);
    const upcoming = active
      .map((n) => ({ note: n, due: dueInfo(n.hanNop, getProgress(n) === 'xong', now) }))
      .filter((x) => x.due && x.due.tone !== 'done' && x.due.date.getTime() - now.getTime() <= 7 * 86400000)
      .sort((a, b) => a.due!.date.getTime() - b.due!.date.getTime());
    return {
      active,
      todayNotes: active.filter((n) => n.ngay === today),
      doing: active.filter((n) => getProgress(n) === 'dang'),
      upcoming,
    };
  }, [notes, today]);

  const fetchBriefing = async () => {
    if (data.active.length === 0) return;
    setLoading(true);
    setError(null);
    const result = await requestBriefing(data.active, today);
    if ('text' in result) setText(result.text);
    else setError(result.error);
    setLoading(false);
  };

  // Lần mở đầu tiên trong ngày: tự lấy bản tin một lần
  useEffect(() => {
    if (!requested.current && text === null && data.active.length > 0) {
      requested.current = true;
      void fetchBriefing();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.active.length]);

  const figures = [
    { label: 'Ghi chú hôm nay', value: data.todayNotes.length },
    { label: 'Đang làm', value: data.doing.length },
    { label: 'Hạn trong 7 ngày', value: data.upcoming.length },
  ];

  return (
    <section
      aria-labelledby="briefing-heading"
      className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="briefing-heading" className="text-[17px] font-bold text-[#111827]">
            Bản tin hôm nay
          </h2>
          <p className="text-[15px] font-semibold text-[#111827] tabular-nums">{formatDateToDisplay(today)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {figures.map((f) => (
            <div key={f.label} className="text-right">
              <p className="text-[22px] font-bold text-[#111827] tabular-nums leading-none">{f.value}</p>
              <p className="text-[12px] text-slate-500">{f.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#F6F8FD] border border-[#DCE5F8] rounded-[12px] p-4 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#2B5BC7]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            AI tóm việc hôm nay
          </span>
          <button
            type="button"
            onClick={() => void fetchBriefing()}
            disabled={loading || data.active.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 h-[30px] rounded-[9px] border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{loading ? 'Đang lấy...' : 'Làm mới'}</span>
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-[13px] font-medium text-red-600">
            {error}
          </p>
        ) : (
          <p className="text-[14px] text-slate-700 leading-relaxed whitespace-pre-wrap" aria-live="polite">
            {text ??
              (loading
                ? 'AI đang đọc tiến độ, độ ưu tiên và hạn nộp của bạn...'
                : data.active.length === 0
                  ? 'Chưa có ghi chú nào để tóm.'
                  : 'Bấm Làm mới để AI tóm việc nên làm hôm nay.')}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-[#111827]">Sắp đến hạn</h3>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500">
            {reminders.offsets.length ? (
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {reminders.offsets.length
              ? `Nhắc ${REMINDER_OPTIONS.filter((o) => reminders.offsets.includes(o.key)).map((o) => o.label).join(', ')}`
              : 'Đang tắt nhắc hạn'}
            <span className="hidden min-[900px]:inline">(đổi ở Lịch và kế hoạch)</span>
          </span>
        </div>
        {data.upcoming.length === 0 ? (
          <p className="text-[13.5px] text-slate-500">
            Không có hạn nộp nào trong 7 ngày tới. Thêm hạn nộp ở form Thêm/Sửa ghi chú.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {data.upcoming.slice(0, 5).map(({ note, due }) => (
              <li key={note.id}>
                <button
                  type="button"
                  onClick={() => onOpenDetail(note)}
                  className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                >
                  <span className="text-[13.5px] font-semibold text-[#111827] min-w-0 truncate">
                    {note.tieuDe || 'Ghi chú không tiêu đề'}
                    <span className="ml-2 text-[12px] font-medium text-slate-500">{note.monHoc}</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11.5px] font-semibold ${DUE_STYLE[due!.tone]}`}>
                    {due!.text}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
