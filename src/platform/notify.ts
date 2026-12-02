/**
 * Thông báo nhắc hạn nộp trên điện thoại (Android) bằng @capacitor/local-notifications.
 * Lịch nhắc được giao cho hệ điều hành, nên vẫn hiện khi đã tắt ứng dụng hoặc khởi động lại máy.
 * Mỗi lần ghi chú hoặc cài đặt nhắc thay đổi thì xóa lịch cũ và đặt lại toàn bộ.
 */
import { type ReminderSettings, planReminders, remainingText } from '../core/reminder-core';

type NoteLike = Parameters<typeof planReminders>[0][number];

function isRealDevice(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/** Số nguyên 31 bit ổn định cho mỗi lời nhắc (Android cần id kiểu int). */
function idOf(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0;
  return (h & 0x7fffffff) || 1;
}

export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function notifyPermission(): Promise<NotifyPermission> {
  if (!isRealDevice()) return 'unsupported';
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const p = await LocalNotifications.checkPermissions();
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function requestNotifyPermission(): Promise<NotifyPermission> {
  if (!isRealDevice()) return 'unsupported';
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const p = await LocalNotifications.requestPermissions();
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unsupported';
  }
}

let pending: Promise<void> = Promise.resolve();

/** Đặt lại toàn bộ lịch nhắc. Gọi nối tiếp nhau để hai lần đặt không chen nhau. */
export function scheduleNativeReminders(notes: NoteLike[], settings: ReminderSettings): Promise<void> {
  pending = pending.then(() => doSchedule(notes, settings)).catch((error) => {
    console.error('Không đặt được lịch nhắc hạn:', error);
  });
  return pending;
}

async function doSchedule(notes: NoteLike[], settings: ReminderSettings) {
  if (!isRealDevice()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const old = await LocalNotifications.getPending();
  if (old.notifications.length) {
    await LocalNotifications.cancel({ notifications: old.notifications.map((n) => ({ id: n.id })) });
  }
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  const now = Date.now();
  const upcoming = planReminders(notes, settings)
    .filter((r) => r.at > now + 30000 && r.due > now)
    .slice(0, 60);
  if (upcoming.length === 0) return;
  await LocalNotifications.schedule({
    notifications: upcoming.map((r) => ({
      id: idOf(r.key),
      title: r.title,
      body: remainingText(r.due, r.at),
      schedule: { at: new Date(r.at), allowWhileIdle: true },
      extra: { noteId: r.noteId },
    })),
  });
}
