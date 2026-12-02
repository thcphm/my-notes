import { Note } from '../types/note';
import { type ReminderKey, offsetMinutes, reminderTitle } from '../core/reminder-core';

/**
 * Tiện ích cho hạn nộp của ghi chú: tính trạng thái hạn, tạo đường dẫn Google Calendar
 * và nội dung file lịch .ics (có nhắc trước 1 ngày và 1 giờ).
 */

export type DueTone = 'late' | 'today' | 'soon' | 'later' | 'done';

export interface DueInfo {
  text: string;
  tone: DueTone;
  date: Date;
}

export const DUE_STYLE: Record<DueTone, string> = {
  late: 'bg-red-50 text-red-700',
  today: 'bg-amber-50 text-amber-700',
  soon: 'bg-amber-50 text-amber-700',
  later: 'bg-slate-100 text-slate-600',
  done: 'bg-emerald-50 text-emerald-700',
};

/** Đọc chuỗi hạn nộp dạng YYYY-MM-DDTHH:mm theo giờ máy. */
export function parseDue(hanNop?: string): Date | null {
  if (!hanNop) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(hanNop);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDue(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Trạng thái hạn nộp so với thời điểm hiện tại. Ghi chú đã xong thì không còn cảnh báo. */
export function dueInfo(hanNop: string | undefined, done: boolean, now: Date = new Date()): DueInfo | null {
  const date = parseDue(hanNop);
  if (!date) return null;
  if (done) return { text: `Đã xong, hạn ${formatDue(date)}`, tone: 'done', date };
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86400000);
  if (date.getTime() < now.getTime()) {
    return { text: days === 0 ? `Quá hạn lúc ${pad(date.getHours())}:${pad(date.getMinutes())}` : `Quá hạn ${-days} ngày`, tone: 'late', date };
  }
  if (days === 0) return { text: `Hạn hôm nay ${pad(date.getHours())}:${pad(date.getMinutes())}`, tone: 'today', date };
  if (days === 1) return { text: `Hạn ngày mai ${pad(date.getHours())}:${pad(date.getMinutes())}`, tone: 'soon', date };
  if (days <= 3) return { text: `Còn ${days} ngày (${formatDue(date)})`, tone: 'soon', date };
  return { text: `Hạn ${formatDue(date)}`, tone: 'later', date };
}

function stamp(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

/** Đường dẫn mở Google Calendar với sự kiện điền sẵn (người dùng tự bấm Lưu bên Google). */
export function calendarUrl(note: Note): string | null {
  const due = parseDue(note.hanNop);
  if (!due) return null;
  const end = new Date(due.getTime() + 30 * 60000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: reminderTitle(note),
    dates: `${stamp(due)}/${stamp(end)}`,
    details: note.noiDung.slice(0, 600),
    ctz: 'Asia/Ho_Chi_Minh',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Giờ UTC dạng 20261209T165900Z: lịch nào cũng hiểu đúng, không cần khai báo múi giờ. */
function utcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/** Chuẩn .ics: mỗi dòng tối đa 75 byte, dòng dài gập xuống dòng mới bắt đầu bằng dấu cách. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const parts: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    if (bytes + size > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += size;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

function icsEvent(note: Note, offsets: ReminderKey[], now: Date): string[] | null {
  const due = parseDue(note.hanNop);
  if (!due) return null;
  const end = new Date(due.getTime() + 30 * 60000);
  const title = icsEscape(reminderTitle(note));
  const lines = [
    'BEGIN:VEVENT',
    `UID:${note.id}@my-notes`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(due)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${icsEscape(note.noiDung.slice(0, 600))}`,
  ];
  for (const key of offsets) {
    lines.push('BEGIN:VALARM', `TRIGGER:-PT${offsetMinutes(key)}M`, 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines;
}

/** Nội dung file .ics cho một hoặc nhiều hạn nộp, mỗi hạn có lời nhắc theo các mốc đã chọn. */
export function icsText(notes: Note[], offsets: ReminderKey[]): string | null {
  const now = new Date();
  const events = notes.map((n) => icsEvent(n, offsets, now)).filter((e): e is string[] => !!e);
  if (events.length === 0) return null;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MY NOTES//Ghi chu ca nhan//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:MY NOTES - Hạn nộp',
    ...events.flat(),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

export function downloadIcs(notes: Note[], offsets: ReminderKey[], fileName: string): boolean {
  const text = icsText(notes, offsets);
  if (!text) return false;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
