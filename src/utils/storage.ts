import { SAMPLE_NOTES } from '../data/sampleNotes';
import { DEFAULT_TAGS, Note } from '../types/note';

/**
 * Các hàm tiện ích đọc/ghi localStorage và định dạng ngày giờ tiếng Việt cho ứng dụng ghi chú.
 */

const NOTES_STORAGE_KEY = 'my_notes_items_v1';
const LAST_UPDATED_KEY = 'my_notes_last_updated_v1';
const LOGO_STORAGE_KEY = 'my_notes_logo_v1';
const TAGS_STORAGE_KEY = 'my_notes_tags_v1';

export function formatDateToDisplay(isoDate: string): string {
  if (!isoDate || !isoDate.includes('-')) return '--/--/----';
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return '--/--/----';
  return `${day}/${month}/${year}`;
}

export function formatDateTimeDisplay(ngay: string, gio: string): string {
  const datePart = formatDateToDisplay(ngay);
  const timePart = gio || '--:--';
  return `${datePart} · ${timePart}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getTodayDisplayDate(): string {
  return formatDateToDisplay(getTodayIsoDate());
}

export function loadNotesFromStorage(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(SAMPLE_NOTES));
      if (!localStorage.getItem(LAST_UPDATED_KEY)) {
        localStorage.setItem(LAST_UPDATED_KEY, '19/11/2026');
      }
      return SAMPLE_NOTES;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(SAMPLE_NOTES));
      return SAMPLE_NOTES;
    }
    return parsed;
  } catch {
    return SAMPLE_NOTES;
  }
}

// Phiên bản dữ liệu đã đọc từ máy chủ và bản đã đồng bộ gần nhất (để không ghi lại khi không đổi gì)
let serverVersion: string | null = null;
let lastSyncedJson: string | null = null;

export function saveNotesToStorage(notes: Note[]): void {
  const json = JSON.stringify(notes);
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, json);
  } catch {
    // Bỏ qua lỗi hạn mức lưu trữ nếu trình duyệt chặn localStorage
  }
  if (json === lastSyncedJson) return;
  // Ghi thêm vào file trên máy (qua máy chủ) để trình duyệt khác cũng thấy
  fetch('/api/notes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes, baseVersion: serverVersion }),
  })
    .then(async (res) => {
      const data = await res.json().catch(() => null);
      if (res.status === 409 && Array.isArray(data?.notes)) {
        // Cửa sổ khác đã lưu bản mới hơn: lấy bản đó và tải lại, không ghi đè
        localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(data.notes));
        window.alert('Ghi chú đã được thay đổi ở một cửa sổ khác. Ứng dụng sẽ tải lại để lấy bản mới nhất; thao tác vừa rồi cần làm lại.');
        window.location.reload();
        return;
      }
      if (res.ok) {
        lastSyncedJson = json;
        if (typeof data?.version === 'string') serverVersion = data.version;
      }
    })
    .catch(() => {
      // Không có máy chủ thì vẫn còn bản trong localStorage
    });
}

/**
 * Trước khi mở ứng dụng: lấy ghi chú từ file trên máy (nếu có) đưa vào localStorage.
 * Nếu máy chưa có file thì giữ nguyên dữ liệu của trình duyệt.
 */
export async function syncNotesFromServer(): Promise<void> {
  try {
    const res = await fetch('/api/notes');
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data?.version === 'string') serverVersion = data.version;
    if (Array.isArray(data?.notes)) {
      lastSyncedJson = JSON.stringify(data.notes);
      localStorage.setItem(NOTES_STORAGE_KEY, lastSyncedJson);
    }
  } catch {
    // Không có máy chủ: dùng dữ liệu sẵn có trong trình duyệt
  }
}

export function loadLastUpdated(): string {
  try {
    return localStorage.getItem(LAST_UPDATED_KEY) || '19/11/2026';
  } catch {
    return '19/11/2026';
  }
}

export function saveLastUpdated(dateDisplay: string): void {
  try {
    localStorage.setItem(LAST_UPDATED_KEY, dateDisplay);
  } catch {
    // Bỏ qua lỗi localStorage
  }
}

export function loadTagCatalog(): string[] {
  try {
    const raw = localStorage.getItem(TAGS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string') : DEFAULT_TAGS;
  } catch {
    return DEFAULT_TAGS;
  }
}

export function saveTagCatalog(tags: string[]): void {
  try {
    localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(tags));
  } catch {
    // Bỏ qua lỗi localStorage
  }
}

export function loadLogoFromStorage(): string | null {
  try {
    return localStorage.getItem(LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLogoToStorage(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(LOGO_STORAGE_KEY);
    }
  } catch {
    // Bỏ qua lỗi vượt dung lượng nếu ảnh quá lớn
  }
}

/** Chế độ giao diện: 'light' (mặc định) hoặc 'tp' (TP mode, phong cách cyber technology). */
export type ThemeMode = 'light' | 'tp';
const THEME_STORAGE_KEY = 'my_notes_theme_v1';

export function loadTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'tp' ? 'tp' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'tp' ? '#05070d' : '#16233D');
  // Light khai báo "chỉ nền sáng" để trình duyệt không tự ép tối; TP mode vốn là nền tối
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', mode === 'tp' ? 'dark' : 'only light');
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Bỏ qua lỗi localStorage
  }
}

export function applySavedTheme(): void {
  applyTheme(loadTheme());
}

/* ---------------- Danh sách môn học / nhóm (lưu ở máy chủ, có bản dự phòng trong trình duyệt) ---------------- */
const SUBJECTS_CACHE_KEY = 'my_notes_subjects_v1';

function isSubjectDefList(v: unknown): v is import('../types/note').SubjectDef[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every(
      (x) =>
        x &&
        typeof x === 'object' &&
        typeof (x as Record<string, unknown>).code === 'string' &&
        typeof (x as Record<string, unknown>).name === 'string' &&
        typeof (x as Record<string, unknown>).color === 'number' &&
        ((x as Record<string, unknown>).kind === 'hoc' || (x as Record<string, unknown>).kind === 'khac')
    )
  );
}

export async function loadSubjectsFromServer(): Promise<import('../types/note').SubjectDef[] | null> {
  try {
    const res = await fetch('/api/subjects');
    if (res.ok) {
      const data = await res.json();
      if (isSubjectDefList(data?.subjects)) {
        try {
          localStorage.setItem(SUBJECTS_CACHE_KEY, JSON.stringify(data.subjects));
        } catch {
          // Bỏ qua lỗi localStorage
        }
        return data.subjects;
      }
    }
  } catch {
    // Máy chủ chưa chạy: dùng bản dự phòng bên dưới
  }
  try {
    const cached = JSON.parse(localStorage.getItem(SUBJECTS_CACHE_KEY) || 'null');
    return isSubjectDefList(cached) ? cached : null;
  } catch {
    return null;
  }
}

export async function saveSubjectsToServer(defs: import('../types/note').SubjectDef[]): Promise<boolean> {
  try {
    localStorage.setItem(SUBJECTS_CACHE_KEY, JSON.stringify(defs));
  } catch {
    // Bỏ qua lỗi localStorage
  }
  try {
    const res = await fetch('/api/subjects', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjects: defs }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
