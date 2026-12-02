/**
 * Chạy MY NOTES trong ứng dụng điện thoại (APK), không cần máy chủ.
 *
 * Trên máy tính, giao diện gọi các API /api/... của server.ts. Trong ứng dụng điện thoại không có máy chủ,
 * nên file này chặn các lời gọi fetch tới /api/... và trả lời ngay trên máy:
 * - ghi chú, dấu xóa, môn học, nhật ký sử dụng lưu trong bộ nhớ của ứng dụng (localStorage của WebView);
 * - các chức năng AI gọi thẳng Gemini bằng khóa API người dùng tự nhập trên điện thoại,
 *   dùng chung lời nhắc và cách kiểm tra kết quả với máy tính (src/core/ai-core.ts).
 * Đồng bộ với máy tính: gửi toàn bộ dữ liệu tới http://<địa chỉ máy tính>:3000/api/sync kèm mã ghép đôi,
 * nhận lại bản đã gộp (src/core/sync-core.ts).
 */
import { type SyncNote, type Tombstones, mergeSync, stampChanges } from '../core/sync-core';
import { type ReminderSettings, cleanReminderSettings } from '../core/reminder-core';
import { scheduleNativeReminders } from './notify';

const DB_KEY = 'my_notes_device_db_v1';
const SETTINGS_KEY = 'my_notes_device_settings_v1';
const NATIVE_FLAG_KEY = 'my_notes_native_preview';

type UsageKind = 'mo' | 'them' | 'sua' | 'xoa' | 'ai';
type UsageDays = Record<string, Partial<Record<UsageKind, number>>>;

interface DeviceDb {
  notes: SyncNote[];
  deleted: Tombstones;
  subjects: unknown[] | null;
  usage: UsageDays;
  /** số lần dùng chưa gửi sang máy tính */
  usageDelta: UsageDays;
  lastSync: number | null;
  version: number;
}

export interface DeviceSettings {
  pcAddress: string;
  pairCode: string;
  apiKey: string;
}

/** Đang chạy trong ứng dụng Android (Capacitor), hoặc đang xem thử chế độ điện thoại bằng ?native=1. */
export function isNativeApp(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  try {
    const q = new URLSearchParams(location.search).get('native');
    if (q === '1') sessionStorage.setItem(NATIVE_FLAG_KEY, '1');
    if (q === '0') sessionStorage.removeItem(NATIVE_FLAG_KEY);
    return sessionStorage.getItem(NATIVE_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

function readDb(): DeviceDb {
  try {
    const raw = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
    if (raw && Array.isArray(raw.notes)) {
      return {
        notes: raw.notes,
        deleted: raw.deleted && typeof raw.deleted === 'object' ? raw.deleted : {},
        subjects: Array.isArray(raw.subjects) ? raw.subjects : null,
        usage: raw.usage && typeof raw.usage === 'object' ? raw.usage : {},
        usageDelta: raw.usageDelta && typeof raw.usageDelta === 'object' ? raw.usageDelta : {},
        lastSync: typeof raw.lastSync === 'number' ? raw.lastSync : null,
        version: typeof raw.version === 'number' ? raw.version : 1,
      };
    }
  } catch {
    // dữ liệu hỏng: bắt đầu lại với kho trống
  }
  return { notes: [], deleted: {}, subjects: null, usage: {}, usageDelta: {}, lastSync: null, version: 1 };
}

function writeDb(db: DeviceDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  rescheduleReminders();
}

/* ---------------- Nhắc hạn nộp trên điện thoại ---------------- */
const REMINDER_KEY = 'my_notes_device_reminders_v1';

function readReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    return cleanReminderSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return cleanReminderSettings(null);
  }
}

let reminderTimer: number | undefined;
/** Ghi chú hoặc cài đặt nhắc vừa đổi: đặt lại lịch thông báo sau một nhịp ngắn (gộp nhiều lần ghi liền nhau). */
export function rescheduleReminders() {
  window.clearTimeout(reminderTimer);
  reminderTimer = window.setTimeout(() => {
    void scheduleNativeReminders(readDb().notes, readReminderSettings());
  }, 800);
}

export function loadDeviceSettings(): DeviceSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    return {
      pcAddress: typeof raw?.pcAddress === 'string' ? raw.pcAddress : '',
      pairCode: typeof raw?.pairCode === 'string' ? raw.pairCode : '',
      apiKey: typeof raw?.apiKey === 'string' ? raw.apiKey : '',
    };
  } catch {
    return { pcAddress: '', pairCode: '', apiKey: '' };
  }
}

export function saveDeviceSettings(next: DeviceSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}

export function deviceSyncInfo(): { lastSync: number | null; noteCount: number } {
  const db = readDb();
  return { lastSync: db.lastSync, noteCount: db.notes.length };
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function logUsage(db: DeviceDb, counts: Partial<Record<UsageKind, number>>) {
  const day = today();
  for (const target of [db.usage, db.usageDelta]) {
    const row = target[day] ?? {};
    for (const [k, n] of Object.entries(counts) as [UsageKind, number][]) {
      if (n > 0) row[k] = (row[k] ?? 0) + n;
    }
    target[day] = row;
  }
}

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/** Địa chỉ máy tính người dùng nhập, chuẩn hóa thành http://ip:cổng */
export function normalizePcAddress(input: string): string {
  let v = input.trim().replace(/\/+$/, '');
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = `http://${v}`;
  if (!/:\d+$/.test(v.replace(/^https?:\/\//i, ''))) v = `${v}:3000`;
  return v;
}

/* ---------------- Trả lời các API ngay trên điện thoại ---------------- */
async function handleApi(url: URL, method: string, bodyText: string | null): Promise<Response> {
  const p = url.pathname;
  const body = bodyText ? JSON.parse(bodyText) : {};
  const db = readDb();

  if (p === '/api/notes' && method === 'GET') {
    logUsage(db, { mo: 1 });
    writeDb(db);
    return json(200, { notes: db.notes, version: String(db.version) });
  }
  if (p === '/api/notes' && method === 'PUT') {
    if (!Array.isArray(body?.notes)) return json(400, { error: 'Dữ liệu ghi chú không hợp lệ.' });
    const before = db.notes;
    const oldById = new Map(before.map((n) => [n.id, JSON.stringify(n)]));
    const newIds = new Set((body.notes as SyncNote[]).map((n) => n.id));
    let them = 0;
    let sua = 0;
    for (const n of body.notes as SyncNote[]) {
      const old = oldById.get(n.id);
      if (old === undefined) them += 1;
      else if (old !== JSON.stringify(n)) sua += 1;
    }
    logUsage(db, { them, sua, xoa: before.filter((n) => !newIds.has(n.id)).length });
    const stamped = stampChanges(before, body.notes, db.deleted, Date.now());
    db.notes = stamped.notes;
    db.deleted = stamped.deleted;
    db.version += 1;
    writeDb(db);
    return json(200, { ok: true, count: db.notes.length, version: String(db.version) });
  }
  if (p === '/api/usage') return json(200, { days: db.usage });
  if (p === '/api/reminders' && method === 'GET') return json(200, { ...readReminderSettings(), background: 'phone' });
  if (p === '/api/reminders' && method === 'PUT') {
    const next = cleanReminderSettings(body);
    localStorage.setItem(REMINDER_KEY, JSON.stringify(next));
    rescheduleReminders();
    return json(200, { ...next, background: 'phone' });
  }

  const core = await import('../core/ai-core');
  const subjects = core.cleanSubjects(db.subjects) ?? core.DEFAULT_SUBJECTS;
  if (p === '/api/subjects' && method === 'GET') return json(200, { subjects });
  if (p === '/api/subjects' && method === 'PUT') {
    const list = core.cleanSubjects(body?.subjects);
    if (!list) return json(400, { error: 'Danh sách môn học không hợp lệ.' });
    db.subjects = list;
    writeDb(db);
    return json(200, { ok: true, subjects: list });
  }

  const apiKey = loadDeviceSettings().apiKey.trim();
  if (p === '/api/ai/config') return json(200, core.aiConfig(subjects, !!apiKey));
  if (p.startsWith('/api/ai/') && method === 'POST') {
    const handler = core.AI_HANDLERS[p.slice('/api/ai/'.length)];
    if (!handler) return json(404, { error: 'Không có chức năng này.' });
    if (!apiKey) return json(503, { error: 'Chưa có khóa Gemini. Vào Đồng bộ và AI để nhập khóa.' });
    logUsage(db, { ai: 1 });
    writeDb(db);
    const { GoogleGenAI } = await import('@google/genai');
    const result = await handler(body, { ai: new GoogleGenAI({ apiKey }), subjects });
    return json(result.status, result.json);
  }
  return json(404, { error: 'Chức năng này chỉ có trên máy tính.' });
}

/* ---------------- Đồng bộ với máy tính ---------------- */
export type SyncResult = { ok: true; notes: number } | { ok: false; error: string };

let realFetch: typeof fetch = (...args) => fetch(...args);

export async function syncWithPc(timeoutMs = 15000): Promise<SyncResult> {
  const settings = loadDeviceSettings();
  const base = normalizePcAddress(settings.pcAddress);
  if (!base || !settings.pairCode.trim()) return { ok: false, error: 'Nhập địa chỉ máy tính và mã ghép đôi trước.' };
  const db = readDb();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await realFetch(`${base}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sync-token': settings.pairCode.trim().toUpperCase() },
      body: JSON.stringify({ notes: db.notes, deleted: db.deleted, subjects: db.subjects, usage: db.usageDelta }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data?.notes)) {
      return { ok: false, error: data?.error || `Máy tính trả lỗi ${res.status}.` };
    }
    // Trong lúc chờ, người dùng có thể đã sửa thêm: gộp phần sửa đó vào bản nhận về rồi mới lưu
    const latest = readDb();
    const changedMeanwhile = latest.version !== db.version;
    const merged = changedMeanwhile
      ? mergeSync({ notes: data.notes, deleted: data.deleted ?? {} }, { notes: latest.notes, deleted: latest.deleted }, Date.now())
      : { notes: data.notes as SyncNote[], deleted: (data.deleted ?? {}) as Tombstones };
    latest.notes = merged.notes;
    latest.deleted = merged.deleted;
    if (Array.isArray(data.subjects)) latest.subjects = data.subjects;
    if (data.usage && typeof data.usage === 'object') latest.usage = data.usage;
    latest.usageDelta = {};
    latest.lastSync = Date.now();
    latest.version += 1;
    writeDb(latest);
    if (changedMeanwhile) return { ok: false, error: 'Có ghi chú sửa trong lúc đồng bộ, máy tính chưa nhận. Bấm Đồng bộ thêm lần nữa.' };
    return { ok: true, notes: data.notes.length };
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      return { ok: false, error: 'Không thấy máy tính trả lời. Kiểm tra hai máy cùng Wi-Fi và MY NOTES đang mở trên máy tính.' };
    }
    return { ok: false, error: 'Không kết nối được máy tính. Kiểm tra địa chỉ, cùng mạng Wi-Fi, và tường lửa Windows cho phép cổng 3000.' };
  } finally {
    clearTimeout(timer);
  }
}

/** Gắn bộ chặn fetch. Gọi một lần trước khi vẽ ứng dụng. */
export function installNativeApi() {
  const original = window.fetch.bind(window);
  realFetch = original;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
    if (url.origin === location.origin && url.pathname.startsWith('/api/')) {
      const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const bodyText = typeof init?.body === 'string' ? init.body : input instanceof Request ? await input.clone().text() : null;
      try {
        return await handleApi(url, method, bodyText);
      } catch (error) {
        console.error('Lỗi xử lý trên điện thoại:', error);
        return json(500, { error: 'Có lỗi khi xử lý trên điện thoại.' });
      }
    }
    return original(input, init);
  };
  document.documentElement.dataset.native = '1';
  rescheduleReminders();
}
