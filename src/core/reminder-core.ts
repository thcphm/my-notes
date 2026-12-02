/**
 * Nhắc hạn nộp: dùng chung cho máy chủ (thông báo Windows chạy ngầm), ứng dụng điện thoại
 * (thông báo của Android) và file lịch .ics.
 * Người dùng chọn nhắc trước 1 tuần, 1 ngày, 1 giờ (chọn nhiều được). Ghi chú đã xong hoặc đã lưu trữ thì không nhắc.
 */

export type ReminderKey = 'tuan' | 'ngay' | 'gio';

export const REMINDER_OPTIONS: { key: ReminderKey; label: string; minutes: number }[] = [
  { key: 'tuan', label: '1 tuần trước', minutes: 7 * 24 * 60 },
  { key: 'ngay', label: '1 ngày trước', minutes: 24 * 60 },
  { key: 'gio', label: '1 giờ trước', minutes: 60 },
];

export interface ReminderSettings {
  offsets: ReminderKey[];
}

export const DEFAULT_REMINDERS: ReminderSettings = { offsets: ['ngay', 'gio'] };

export function cleanReminderSettings(raw: unknown): ReminderSettings {
  const list = (raw as { offsets?: unknown })?.offsets;
  if (!Array.isArray(list)) return { offsets: [...DEFAULT_REMINDERS.offsets] };
  const keys = REMINDER_OPTIONS.map((o) => o.key).filter((k) => list.includes(k));
  return { offsets: keys };
}

export function offsetMinutes(key: ReminderKey): number {
  return REMINDER_OPTIONS.find((o) => o.key === key)?.minutes ?? 0;
}

interface DueNoteLike {
  id: string;
  tieuDe?: string;
  monHoc?: string;
  hanNop?: string;
  tienDo?: string;
  luuTru?: boolean;
}

export interface Reminder {
  /** khóa duy nhất: ghi chú + hạn nộp + mốc nhắc; đổi hạn thì thành lời nhắc mới */
  key: string;
  noteId: string;
  offset: ReminderKey;
  at: number;
  due: number;
  title: string;
}

/** Đọc hạn nộp dạng YYYY-MM-DDTHH:mm theo giờ máy. */
export function parseDueTime(hanNop?: string): number | null {
  if (!hanNop) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(hanNop);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])).getTime();
}

export function reminderTitle(note: DueNoteLike): string {
  const name = note.tieuDe?.trim() || 'Ghi chú không tiêu đề';
  return note.monHoc ? `Hạn nộp: ${name} (${note.monHoc})` : `Hạn nộp: ${name}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "Còn 3 ngày, hạn 09/12 23:59" tính từ thời điểm hiện tại. */
export function remainingText(due: number, now: number): string {
  const d = new Date(due);
  const when = `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const mins = Math.max(0, Math.round((due - now) / 60000));
  const left =
    mins < 60 ? `Còn ${mins} phút` : mins < 24 * 60 ? `Còn ${Math.round(mins / 60)} giờ` : `Còn ${Math.round(mins / 1440)} ngày`;
  return `${left}, hạn ${when}`;
}

/** Mọi lời nhắc của các hạn nộp chưa xong, theo các mốc đã chọn. */
export function planReminders(notes: DueNoteLike[], settings: ReminderSettings): Reminder[] {
  const out: Reminder[] = [];
  for (const note of notes) {
    if (note.luuTru || note.tienDo === 'xong') continue;
    const due = parseDueTime(note.hanNop);
    if (due === null) continue;
    for (const offset of settings.offsets) {
      out.push({
        key: `${note.id}|${note.hanNop}|${offset}`,
        noteId: note.id,
        offset,
        at: due - offsetMinutes(offset) * 60000,
        due,
        title: reminderTitle(note),
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Lời nhắc đến giờ hiện mà chưa hiện. Mỗi ghi chú chỉ hiện một thông báo (mốc gần hạn nhất đã tới),
 * các mốc cũ hơn của cùng ghi chú coi như đã hiện để máy tắt lâu mở lại không bị báo dồn.
 * Trả về cả các khóa cần đánh dấu đã hiện.
 */
export function remindersDue(
  reminders: Reminder[],
  now: number,
  sent: Record<string, number>
): { show: Reminder[]; markSent: string[] } {
  const latestByNote = new Map<string, Reminder>();
  const markSent: string[] = [];
  for (const r of reminders) {
    if (r.at > now || r.due <= now || sent[r.key]) continue;
    markSent.push(r.key);
    const prev = latestByNote.get(r.noteId);
    if (!prev || r.at > prev.at) latestByNote.set(r.noteId, r);
  }
  return { show: [...latestByNote.values()].sort((a, b) => a.due - b.due), markSent };
}
