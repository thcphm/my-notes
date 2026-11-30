/**
 * Đồng bộ ghi chú giữa ứng dụng trên máy tính và ứng dụng trên điện thoại qua Wi-Fi.
 *
 * Mỗi ghi chú mang thời điểm sửa gần nhất (capNhat, mili giây). Ghi chú bị xóa để lại một "dấu xóa"
 * (id -> thời điểm xóa) để bên kia biết mà xóa theo, thay vì chép ngược lại.
 * Khi gộp hai bên: cùng một id thì giữ bản sửa sau cùng; dấu xóa mới hơn bản sửa thì ghi chú bị bỏ.
 * File này không phụ thuộc trình duyệt hay Node nên máy chủ và điện thoại dùng chung.
 */

export interface SyncNote {
  id: string;
  capNhat?: number;
  [key: string]: unknown;
}

/** id ghi chú -> thời điểm xóa (mili giây) */
export type Tombstones = Record<string, number>;

export interface SyncState {
  notes: SyncNote[];
  deleted: Tombstones;
}

/** Dấu xóa cũ hơn mốc này được bỏ đi để file không phình mãi (180 ngày). */
export const TOMBSTONE_KEEP_MS = 180 * 24 * 60 * 60 * 1000;

/** Nội dung ghi chú, bỏ trường capNhat, để so xem có thật sự sửa hay không. */
function body(note: SyncNote): string {
  const { capNhat: _ignored, ...rest } = note;
  return JSON.stringify(rest);
}

/**
 * Đóng dấu thời điểm cho lần lưu: ghi chú mới hoặc có nội dung khác bản trước thì capNhat = now,
 * ghi chú không đổi giữ capNhat cũ, ghi chú biến mất thì thêm dấu xóa.
 */
export function stampChanges(before: SyncNote[], after: SyncNote[], deleted: Tombstones, now: number): SyncState {
  const old = new Map(before.map((n) => [n.id, n]));
  const notes = after.map((n) => {
    const prev = old.get(n.id);
    if (prev && body(prev) === body(n)) {
      return prev.capNhat ? { ...n, capNhat: prev.capNhat } : n;
    }
    return { ...n, capNhat: now };
  });
  const keep = new Set(after.map((n) => n.id));
  const nextDeleted: Tombstones = { ...deleted };
  for (const n of before) {
    if (!keep.has(n.id)) nextDeleted[n.id] = now;
  }
  // ghi chú được tạo lại với id cũ thì bỏ dấu xóa
  for (const id of keep) delete nextDeleted[id];
  return { notes, deleted: pruneTombstones(nextDeleted, now) };
}

export function pruneTombstones(deleted: Tombstones, now: number): Tombstones {
  const out: Tombstones = {};
  for (const [id, at] of Object.entries(deleted)) {
    if (typeof at === 'number' && Number.isFinite(at) && now - at < TOMBSTONE_KEEP_MS) out[id] = at;
  }
  return out;
}

/**
 * Gộp dữ liệu hai bên. Thứ tự kết quả theo bên "chính" (máy tính), ghi chú chỉ có ở bên kia nối vào cuối.
 * Cùng thời điểm sửa thì giữ bản của bên chính.
 */
export function mergeSync(main: SyncState, other: SyncState, now: number): SyncState {
  const deleted: Tombstones = { ...main.deleted };
  for (const [id, at] of Object.entries(other.deleted)) {
    if (typeof at === 'number' && at > (deleted[id] ?? 0)) deleted[id] = at;
  }
  const otherById = new Map(other.notes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const notes: SyncNote[] = [];
  const take = (n: SyncNote) => {
    const at = n.capNhat ?? 0;
    const gone = deleted[n.id];
    if (gone !== undefined && gone >= at) return;
    notes.push(n);
  };
  for (const mine of main.notes) {
    seen.add(mine.id);
    const theirs = otherById.get(mine.id);
    take(theirs && (theirs.capNhat ?? 0) > (mine.capNhat ?? 0) ? theirs : mine);
  }
  for (const theirs of other.notes) {
    if (!seen.has(theirs.id)) {
      seen.add(theirs.id);
      take(theirs);
    }
  }
  // ghi chú còn tồn tại thì không giữ dấu xóa cũ hơn nó
  for (const n of notes) delete deleted[n.id];
  return { notes, deleted: pruneTombstones(deleted, now) };
}

/** Môn học / nhóm: giữ danh sách và thứ tự của máy tính, thêm các mục chỉ điện thoại mới có. */
export function mergeSubjects<T extends { code: string }>(main: T[], other: T[], max = 20): T[] {
  const codes = new Set(main.map((s) => s.code));
  const out = [...main];
  for (const s of other) {
    if (!codes.has(s.code) && out.length < max) {
      codes.add(s.code);
      out.push(s);
    }
  }
  return out;
}

/** Kiểm tra dữ liệu ghi chú nhận qua mạng: mảng đối tượng có id dạng chuỗi, không trùng. */
export function cleanSyncNotes(input: unknown): SyncNote[] | null {
  if (!Array.isArray(input) || input.length > 5000) return null;
  const ids = new Set<string>();
  for (const n of input) {
    if (!n || typeof n !== 'object' || typeof (n as SyncNote).id !== 'string') return null;
    const id = (n as SyncNote).id;
    if (!id || id.length > 100 || ids.has(id)) return null;
    ids.add(id);
    const at = (n as SyncNote).capNhat;
    if (at !== undefined && (typeof at !== 'number' || !Number.isFinite(at))) return null;
  }
  return input as SyncNote[];
}

export function cleanTombstones(input: unknown): Tombstones {
  const out: Tombstones = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [id, at] of Object.entries(input as Record<string, unknown>)) {
    if (id.length <= 100 && typeof at === 'number' && Number.isFinite(at)) out[id] = at;
  }
  return out;
}
