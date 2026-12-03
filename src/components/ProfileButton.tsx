import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UserRound } from 'lucide-react';
import {
  PROFILE_EDIT_EVENT,
  PROFILE_EVENT,
  UserProfile,
  initials,
  loadProfile,
  saveProfile,
} from '../utils/profile';

/**
 * Tên, mã số và ô chữ cái đầu ở góc phải thanh trên cùng.
 * Bấm vào để sửa. Chưa nhập gì thì hiện "Nhập tên của bạn".
 */
export const ProfileButton: React.FC = () => {
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [open, setOpen] = useState(false);
  const [ten, setTen] = useState('');
  const [maSo, setMaSo] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onChange = (e: Event) => setProfile((e as CustomEvent<UserProfile>).detail);
    const onEdit = () => setOpen(true);
    window.addEventListener(PROFILE_EVENT, onChange);
    window.addEventListener(PROFILE_EDIT_EVENT, onEdit);
    return () => {
      window.removeEventListener(PROFILE_EVENT, onChange);
      window.removeEventListener(PROFILE_EDIT_EVENT, onEdit);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setTen(profile.ten);
    setMaSo(profile.maSo);
    const t = setTimeout(() => nameRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
    // chỉ nạp lại khi mở hộp
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const label = [profile.ten, profile.maSo].filter(Boolean).join(' - ');
  const short = initials(profile.ten);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfile({ ten, maSo });
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Đổi tên và mã số"
        aria-label={label ? `Người dùng: ${label}. Bấm để đổi` : 'Nhập tên của bạn'}
        className="hidden min-[480px]:flex items-center gap-2 min-[900px]:gap-3 rounded-full pl-1 pr-1 sm:pl-3 py-1 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
      >
        <span
          className={`hidden sm:inline-block text-[12.5px] font-medium tracking-wide whitespace-nowrap max-w-[240px] truncate ${
            label ? 'text-slate-200' : 'text-slate-400'
          }`}
        >
          {label || 'Nhập tên của bạn'}
        </span>
        <span className="w-9 h-9 rounded-full bg-[#2B3B58] border border-white/15 flex items-center justify-center text-[12px] font-bold text-white shrink-0">
          {short || <UserRound className="w-4 h-4 text-slate-300" aria-hidden="true" />}
        </span>
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-900/40 px-4 pt-[12vh]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form
            onSubmit={submit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-title"
            className="w-full max-w-[380px] bg-white text-slate-800 rounded-[14px] border border-slate-200 p-5 shadow-xl"
          >
            <h2 id="profile-title" className="text-[17px] font-bold text-slate-900">
              Tên và mã số
            </h2>
            <p className="mt-1 text-[13px] text-slate-500">
              Tên này chỉ lưu trên máy này, không có sẵn tên ai trong ứng dụng.
            </p>

            <label className="block mt-4 text-[13px] font-semibold text-slate-700" htmlFor="profile-ten">
              Họ và tên
            </label>
            <input
              id="profile-ten"
              ref={nameRef}
              value={ten}
              onChange={(e) => setTen(e.target.value)}
              maxLength={60}
              placeholder="Ví dụ: Nguyễn Văn An"
              autoComplete="name"
              className="mt-1.5 w-full h-10 px-3 rounded-[8px] border border-slate-300 bg-white text-[14px] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]"
            />

            <label className="block mt-3 text-[13px] font-semibold text-slate-700" htmlFor="profile-ma">
              Mã số sinh viên <span className="font-normal text-slate-400">(không bắt buộc)</span>
            </label>
            <input
              id="profile-ma"
              value={maSo}
              onChange={(e) => setMaSo(e.target.value.toUpperCase())}
              maxLength={30}
              placeholder="Ví dụ: PS12345"
              className="mt-1.5 w-full h-10 px-3 rounded-[8px] border border-slate-300 bg-white text-[14px] uppercase focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]"
            />

            <div className="mt-5 flex items-center justify-between gap-2">
              {profile.ten || profile.maSo ? (
                <button
                  type="button"
                  onClick={() => {
                    saveProfile({ ten: '', maSo: '' });
                    setOpen(false);
                  }}
                  className="text-[13px] font-medium text-red-700 hover:underline cursor-pointer"
                >
                  Xóa tên khỏi máy này
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-9 px-3.5 rounded-[8px] text-[13.5px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-[8px] bg-[#2D5BD0] text-white text-[13.5px] font-semibold hover:bg-[#244bb0] cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </>
  );
};
