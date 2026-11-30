/**
 * Định nghĩa các kiểu dữ liệu cốt lõi và danh sách môn học / nhóm (người dùng tự thêm, sửa, xóa) của MY NOTES.
 */

/** Mã môn học hoặc nhóm, ví dụ ITI102, CANHAN. Danh sách do người dùng quản lý. */
export type SubjectCode = string;

export type CategoryFilter = 'all' | 'today' | 'last5' | 'important' | 'archived';

export type SortOrder = 'newest' | 'oldest';

export interface Note {
  id: string;
  ngay: string; // Định dạng YYYY-MM-DD
  gio: string; // Định dạng HH:mm
  tieuDe: string;
  noiDung: string;
  monHoc: SubjectCode;
  quanTrong: boolean;
  luuTru: boolean;
  tags?: string[]; // Phân loại/Tag, viết liền, không kèm dấu #
  uuTien?: Priority; // Độ ưu tiên
  viecCanLam?: TaskItem[]; // Danh sách việc cần làm đã lưu (AI trích, người dùng tick)
  tienDo?: Progress; // Tiến độ của ghi chú
  hanNop?: string; // Hạn nộp, dạng YYYY-MM-DDTHH:mm theo giờ máy
}

export type Progress = 'chua' | 'dang' | 'xong';

export const PROGRESS_LIST: Progress[] = ['chua', 'dang', 'xong'];

export const PROGRESS_LABEL: Record<Progress, string> = {
  chua: 'Chưa làm',
  dang: 'Đang làm',
  xong: 'Đã xong',
};

export const PROGRESS_STYLE: Record<Progress, string> = {
  chua: 'bg-slate-100 text-slate-700 border-slate-200',
  dang: 'bg-blue-50 text-blue-700 border-blue-200',
  xong: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

/** Ghi chú cũ chưa đặt tiến độ được coi là Chưa làm. */
export function getProgress(note: { tienDo?: Progress }): Progress {
  return note.tienDo ?? 'chua';
}

export interface TaskItem {
  text: string;
  done: boolean;
}

export type Priority = 'cao' | 'trung-binh' | 'thap';

export const PRIORITY_LIST: Priority[] = ['cao', 'trung-binh', 'thap'];

export const PRIORITY_LABEL: Record<Priority, string> = {
  cao: 'Cao',
  'trung-binh': 'Trung bình',
  thap: 'Thấp',
};

export const PRIORITY_STYLE: Record<Priority, string> = {
  cao: 'bg-red-50 text-red-700',
  'trung-binh': 'bg-amber-50 text-amber-700',
  thap: 'bg-slate-100 text-slate-600',
};

export const DEFAULT_TAGS: string[] = ['HọcTập', 'CôngViệc', 'CáNhân'];

/** Ghi chú cũ chưa có độ ưu tiên: ghi chú gắn sao được coi là ưu tiên Cao. */
export function getPriority(note: { uuTien?: Priority; quanTrong: boolean }): Priority {
  return note.uuTien ?? (note.quanTrong ? 'cao' : 'trung-binh');
}

/** Chuẩn hóa tên tag: bỏ dấu #, bỏ khoảng trắng và dấu phẩy, tối đa 24 ký tự. */
export function cleanTag(raw: string): string {
  return raw.replace(/[#,\s]+/g, '').slice(0, 24);
}

/** Số màu có sẵn cho môn/nhóm; mỗi màu có biến CSS --pal-N cho chế độ Sáng và Tối. */
export const SUBJECT_COLOR_COUNT = 8;

export type SubjectKind = 'hoc' | 'khac';

/** Một môn học hoặc nhóm do người dùng tạo; lưu ở máy chủ trong du-lieu/mon-hoc.json. */
export interface SubjectDef {
  code: SubjectCode;
  name: string;
  color: number;
  kind: SubjectKind;
}

export const DEFAULT_SUBJECTS: SubjectDef[] = [
  { code: 'ITI102', name: 'CNTT 4.0', color: 0, kind: 'hoc' },
  { code: 'COM108', name: 'Nhập môn lập trình', color: 1, kind: 'hoc' },
  { code: 'COM109', name: 'Tin học & AI', color: 2, kind: 'hoc' },
  { code: 'CANHAN', name: 'Cá nhân', color: 3, kind: 'khac' },
];

export interface SubjectMeta {
  code: SubjectCode;
  name: string;
  color: number;
  kind: SubjectKind;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  selectedBorder: string;
  selectedBg: string;
}

function metaOf(def: SubjectDef): SubjectMeta {
  const i = Math.min(SUBJECT_COLOR_COUNT - 1, Math.max(0, Math.round(def.color) || 0));
  return {
    code: def.code,
    name: def.name,
    color: i,
    kind: def.kind,
    accentColor: `var(--pal-${i})`,
    badgeBg: `var(--pal-${i}-bg)`,
    badgeText: `var(--pal-${i}-text)`,
    selectedBorder: `var(--pal-${i})`,
    selectedBg: `var(--pal-${i}-sel)`,
  };
}

/**
 * Danh sách môn/nhóm đang dùng. Hai biến này được cập nhật tại chỗ bằng setSubjects()
 * để mọi thành phần đang import chúng đọc được danh sách mới ở lần vẽ lại kế tiếp.
 */
export const SUBJECTS: Record<SubjectCode, SubjectMeta> = {};
export const SUBJECT_LIST: SubjectMeta[] = [];

export function setSubjects(defs: SubjectDef[]): void {
  for (const key of Object.keys(SUBJECTS)) delete SUBJECTS[key];
  SUBJECT_LIST.length = 0;
  for (const def of defs) {
    const meta = metaOf(def);
    SUBJECTS[def.code] = meta;
    SUBJECT_LIST.push(meta);
  }
}
setSubjects(DEFAULT_SUBJECTS);

export function getSubjectDefs(): SubjectDef[] {
  return SUBJECT_LIST.map(({ code, name, color, kind }) => ({ code, name, color, kind }));
}

/** Lấy thông tin môn/nhóm theo mã; mã không còn trong danh sách thì trả về màu xám để ghi chú vẫn hiện được. */
export function subjectOf(code: SubjectCode): SubjectMeta {
  return SUBJECTS[code] ?? { ...metaOf({ code, name: code || 'Chưa phân loại', color: 6, kind: 'khac' }) };
}

/** Chuẩn hóa mã môn/nhóm: chữ in hoa, số, gạch ngang; tối đa 12 ký tự. */
export function cleanSubjectCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '')
    .slice(0, 12);
}
