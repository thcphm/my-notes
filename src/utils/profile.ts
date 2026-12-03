/**
 * Tên và mã số của người dùng hiện trên thanh trên cùng.
 * Mỗi máy tự lưu của mình (localStorage), không ghi sẵn tên ai trong mã nguồn,
 * nên người khác tải app về sẽ tự nhập tên và mã số của họ.
 */

export interface UserProfile {
  ten: string;
  maSo: string;
}

const KEY = 'my_notes_profile_v1';
export const PROFILE_EVENT = 'profile:change';
export const PROFILE_EDIT_EVENT = 'profile:edit';

export function loadProfile(): UserProfile {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        ten: typeof raw.ten === 'string' ? raw.ten : '',
        maSo: typeof raw.maSo === 'string' ? raw.maSo : '',
      };
    }
  } catch {
    /* bỏ qua dữ liệu hỏng */
  }
  return { ten: '', maSo: '' };
}

export function saveProfile(p: UserProfile) {
  const clean = { ten: p.ten.trim().slice(0, 60), maSo: p.maSo.trim().slice(0, 30) };
  try {
    if (!clean.ten && !clean.maSo) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    /* trình duyệt chặn lưu: vẫn đổi trên màn hình */
  }
  window.dispatchEvent(new CustomEvent(PROFILE_EVENT, { detail: clean }));
}

/** Chữ cái đầu của từ đầu và từ cuối trong tên, ví dụ "Nguyễn Văn An" thành "NA". */
export function initials(ten: string): string {
  const words = ten.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toLocaleUpperCase('vi-VN');
}

export function openProfileEditor() {
  window.dispatchEvent(new Event(PROFILE_EDIT_EVENT));
}
