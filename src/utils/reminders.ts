import { useEffect, useSyncExternalStore } from 'react';
import { Note } from '../types/note';
import {
  DEFAULT_REMINDERS,
  type ReminderKey,
  cleanReminderSettings,
  planReminders,
  remainingText,
  remindersDue,
} from '../core/reminder-core';

/**
 * Cài đặt nhắc hạn nộp phía giao diện.
 * - Máy tính (Windows): máy chủ tự hiện thông báo Windows, kể cả khi đã đóng cửa sổ MY NOTES.
 * - Điện thoại: Android hiện thông báo kể cả khi đã tắt ứng dụng (src/platform/notify.ts).
 * - Nơi khác (ví dụ bản chạy trên Google AI Studio): trình duyệt hiện thông báo khi trang đang mở.
 */

export type ReminderBackground = 'windows' | 'phone' | 'none';

export interface ReminderState {
  offsets: ReminderKey[];
  background: ReminderBackground;
  loaded: boolean;
}

let state: ReminderState = { offsets: [...DEFAULT_REMINDERS.offsets], background: 'none', loaded: false };
const listeners = new Set<() => void>();
const set = (next: ReminderState) => {
  state = next;
  listeners.forEach((fn) => fn());
};

export function getReminderState(): ReminderState {
  return state;
}

function fromServer(data: unknown): ReminderState {
  const bg = (data as { background?: string })?.background;
  return {
    offsets: cleanReminderSettings(data).offsets,
    background: bg === 'windows' || bg === 'phone' ? bg : 'none',
    loaded: true,
  };
}

export async function loadReminders(): Promise<ReminderState> {
  try {
    const res = await fetch('/api/reminders');
    if (res.ok) set(fromServer(await res.json()));
  } catch {
    // Không đọc được thì dùng mặc định: nhắc trước 1 ngày và 1 giờ
  }
  return state;
}

export async function saveReminderOffsets(offsets: ReminderKey[]): Promise<ReminderState> {
  set({ ...state, offsets });
  try {
    const res = await fetch('/api/reminders', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offsets }),
    });
    if (res.ok) set(fromServer(await res.json()));
  } catch {
    // Lưu lỗi thì vẫn giữ lựa chọn trên giao diện cho lần này
  }
  return state;
}

export function useReminderState(): ReminderState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state
  );
}

/* ---------- Thông báo trình duyệt khi không có thông báo chạy ngầm ---------- */
const SENT_KEY = 'my_notes_reminders_sent_v1';

function readSent(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function browserNotifyAllowed(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

function checkInPage(notes: Note[]) {
  if (state.background !== 'none' || !browserNotifyAllowed()) return;
  const now = Date.now();
  const sent = readSent();
  const { show, markSent } = remindersDue(planReminders(notes, state), now, sent);
  if (markSent.length === 0) return;
  for (const r of show.slice(0, 3)) {
    try {
      new Notification(r.title, { body: remainingText(r.due, now), tag: r.key, icon: '/pwa-192x192.png' });
    } catch {
      // Một số trình duyệt chỉ cho hiện thông báo qua service worker; bỏ qua
    }
  }
  for (const k of markSent) sent[k] = now;
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {
    // Không lưu được thì lần sau có thể báo lại; chấp nhận
  }
}

/** Gắn trong App: đọc cài đặt một lần, và khi không có thông báo chạy ngầm thì tự kiểm tra mỗi phút. */
export function useInPageReminders(notes: Note[]) {
  useEffect(() => {
    if (!state.loaded) void loadReminders();
  }, []);
  useEffect(() => {
    checkInPage(notes);
    const id = window.setInterval(() => checkInPage(notes), 60000);
    return () => window.clearInterval(id);
  }, [notes]);
}
