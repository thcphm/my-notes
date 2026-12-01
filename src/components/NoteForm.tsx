import React, { useState } from 'react';
import { Calendar, Check, Clock, Sparkles, Star, X } from 'lucide-react';
import {
  Note,
  PRIORITY_LABEL,
  PRIORITY_LIST,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  Priority,
  Progress,
  SUBJECT_LIST,
  SubjectCode,
  cleanTag,
  getPriority,
  getProgress,
} from '../types/note';
import { getCurrentTimeHHMM, getTodayIsoDate } from '../utils/storage';
import { NoteCard } from './NoteCard';

/**
 * Thành phần NoteForm (Màn hình 02): Biểu mẫu Thêm mới hoặc Chỉnh sửa ghi chú.
 * Bao gồm kiểm tra hợp lệ các trường bắt buộc (thời gian, nội dung, môn học),
 * nút "Dùng giờ hiện tại", nút "AI gợi ý tiêu đề" qua Gemini API, bộ đếm 3000 ký tự,
 * xem trước thẻ trực tiếp ở cột phải và 4 dòng gợi ý sử dụng.
 */

export interface NoteFormValues {
  ngay: string;
  gio: string;
  tieuDe: string;
  noiDung: string;
  monHoc: SubjectCode | '';
  quanTrong: boolean;
}

interface NoteFormProps {
  editingNote: Note | null;
  initialDate?: string | null;
  initialProgress?: Progress | null;
  allTags: string[];
  onSave: (values: Omit<Note, 'id' | 'luuTru'>) => void;
  onCancel: () => void;
}

interface ValidationErrors {
  thoiGian?: string;
  noiDung?: string;
  monHoc?: string;
}

export const NoteForm: React.FC<NoteFormProps> = ({
  editingNote,
  initialDate,
  initialProgress,
  allTags,
  onSave,
  onCancel,
}) => {
  const isEditing = editingNote !== null;

  const [ngay, setNgay] = useState<string>(editingNote?.ngay ?? initialDate ?? '');
  const [gio, setGio] = useState<string>(editingNote?.gio ?? (initialDate ? '08:00' : ''));
  const [tieuDe, setTieuDe] = useState<string>(editingNote?.tieuDe ?? '');
  const [noiDung, setNoiDung] = useState<string>(editingNote?.noiDung ?? '');
  const [monHoc, setMonHoc] = useState<SubjectCode | ''>(
    editingNote?.monHoc ?? ''
  );
  const [quanTrong, setQuanTrong] = useState<boolean>(
    editingNote?.quanTrong ?? false
  );

  const [uuTien, setUuTien] = useState<Priority>(
    editingNote ? getPriority(editingNote) : 'trung-binh'
  );
  const [hanNgay, setHanNgay] = useState<string>(editingNote?.hanNop?.slice(0, 10) ?? '');
  const [hanGio, setHanGio] = useState<string>(editingNote?.hanNop?.slice(11, 16) ?? '');
  const [tienDo, setTienDo] = useState<Progress>(editingNote ? getProgress(editingNote) : initialProgress ?? 'chua');
  const [tags, setTags] = useState<string[]>(editingNote?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [isTagAiLoading, setIsTagAiLoading] = useState(false);
  const [tagAiError, setTagAiError] = useState<string | null>(null);

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleUseCurrentTime = () => {
    setNgay(getTodayIsoDate());
    setGio(getCurrentTimeHHMM());
    setErrors((prev) => ({ ...prev, thoiGian: undefined }));
  };

  const handleSuggestTitle = async () => {
    if (!noiDung.trim()) {
      setAiError('Vui lòng nhập nội dung ghi chú trước khi gợi ý tiêu đề.');
      return;
    }

    setIsAiLoading(true);
    setAiError(null);

    try {
      const response = await fetch('/api/ai/suggest-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: noiDung }),
      });

      const data = await response.json();
      if (!response.ok || !data?.title) {
        setAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }

      setTieuDe(data.title);
    } catch {
      setAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const addTag = (raw: string) => {
    const tag = cleanTag(raw);
    if (!tag) return;
    setTags((prev) =>
      prev.some((t) => t.toLowerCase() === tag.toLowerCase()) || prev.length >= 5
        ? prev
        : [...prev, tag]
    );
  };

  const handleSuggestTags = async () => {
    if (!noiDung.trim()) {
      setTagAiError('Vui lòng nhập nội dung ghi chú trước khi gợi ý tag.');
      return;
    }
    setIsTagAiLoading(true);
    setTagAiError(null);
    try {
      const response = await fetch('/api/ai/suggest-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: tieuDe, content: noiDung, available: allTags }),
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data?.tags) || data.tags.length === 0) {
        setTagAiError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      for (const tag of data.tags as string[]) addTag(tag);
      if (PRIORITY_LIST.includes(data.uuTien)) setUuTien(data.uuTien);
    } catch {
      setTagAiError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setIsTagAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: ValidationErrors = {};

    if (!ngay.trim() || !gio.trim()) {
      nextErrors.thoiGian = 'Vui lòng chọn đầy đủ ngày và giờ.';
    }
    if (!noiDung.trim()) {
      nextErrors.noiDung = 'Vui lòng nhập nội dung ghi chú.';
    }
    if (!monHoc) {
      nextErrors.monHoc = 'Vui lòng chọn một môn học.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      ngay: ngay.trim(),
      gio: gio.trim(),
      tieuDe: tieuDe.trim(),
      noiDung: noiDung.trim().slice(0, 3000),
      monHoc: monHoc as SubjectCode,
      quanTrong,
      tags,
      uuTien,
      tienDo,
      hanNop: hanNgay ? `${hanNgay}T${hanGio || '23:59'}` : undefined,
    });
  };

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-5">
      {/* Đường dẫn và tiêu đề màn hình */}
      <div>
        <nav aria-label="Đường dẫn" className="text-[13px] text-slate-500 mb-1">
          <button
            type="button"
            onClick={onCancel}
            className="hover:text-[#3B6FE0] font-medium focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            Ghi chú cá nhân
          </button>
          <span className="mx-1.5" aria-hidden="true">
            ›
          </span>
          <span className="font-semibold text-slate-700">
            {isEditing ? 'Sửa ghi chú' : 'Thêm ghi chú mới'}
          </span>
        </nav>

        <h1 className="text-[26px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">
          {isEditing ? 'Sửa ghi chú' : 'Thêm ghi chú mới'}
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          Nhập thời gian, nội dung và chọn môn học của ghi chú.
        </p>
      </div>

      {/* Bố cục 2 cột: Biểu mẫu bên trái, Xem trước & Gợi ý bên phải */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-[1fr_340px] gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white rounded-[12px] border border-slate-200/90 p-5 min-[900px]:p-6 flex flex-col gap-5"
        >
          {/* THỜI GIAN */}
          <div>
            <label className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2">
              THỜI GIAN <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Calendar
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="date"
                  value={ngay}
                  aria-label="Ngày ghi chú"
                  onChange={(e) => {
                    setNgay(e.target.value);
                    if (e.target.value && gio) {
                      setErrors((prev) => ({ ...prev, thoiGian: undefined }));
                    }
                  }}
                  className={`w-full h-[44px] pl-10 pr-3 bg-white border rounded-[12px] text-[14px] text-[#111827] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] ${
                    errors.thoiGian ? 'border-red-500' : 'border-slate-200'
                  }`}
                />
              </div>

              <div className="relative sm:w-[150px]">
                <Clock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="time"
                  value={gio}
                  aria-label="Giờ ghi chú"
                  onChange={(e) => {
                    setGio(e.target.value);
                    if (ngay && e.target.value) {
                      setErrors((prev) => ({ ...prev, thoiGian: undefined }));
                    }
                  }}
                  className={`w-full h-[44px] pl-10 pr-3 bg-white border rounded-[12px] text-[14px] text-[#111827] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] ${
                    errors.thoiGian ? 'border-red-500' : 'border-slate-200'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={handleUseCurrentTime}
                className="h-[44px] px-4 bg-[#EAF0FC] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[13.5px] font-semibold rounded-[12px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
              >
                Dùng giờ hiện tại
              </button>
            </div>
            {errors.thoiGian && (
              <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-red-600">
                {errors.thoiGian}
              </p>
            )}
          </div>

          {/* TIÊU ĐỀ + AI GỢI Ý TIÊU ĐỀ */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label
                htmlFor="note-title-input"
                className="text-[12px] font-bold tracking-wider text-slate-600 uppercase"
              >
                TIÊU ĐỀ
              </label>

              <button
                type="button"
                onClick={handleSuggestTitle}
                disabled={isAiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-[#EEF3FD] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[12.5px] font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAiLoading ? 'Đang xử lý...' : 'AI gợi ý tiêu đề'}</span>
              </button>
            </div>

            <input
              id="note-title-input"
              type="text"
              value={tieuDe}
              onChange={(e) => setTieuDe(e.target.value)}
              placeholder="Ví dụ: Nộp Lab 6"
              className="w-full h-[44px] px-4 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
            />
            {aiError && (
              <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-red-600">
                {aiError}
              </p>
            )}
          </div>

          {/* NỘI DUNG GHI CHÚ */}
          <div>
            <label
              htmlFor="note-content-input"
              className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2"
            >
              NỘI DUNG GHI CHÚ <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <textarea
                id="note-content-input"
                value={noiDung}
                maxLength={3000}
                rows={5}
                onChange={(e) => {
                  const val = e.target.value.slice(0, 3000);
                  setNoiDung(val);
                  if (val.trim()) {
                    setErrors((prev) => ({ ...prev, noiDung: undefined }));
                  }
                }}
                placeholder="Nhập nội dung ghi chú..."
                className={`w-full px-4 pt-3.5 pb-8 bg-white border rounded-[12px] text-[14px] text-[#111827] placeholder:text-slate-400 resize-y focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] ${
                  errors.noiDung ? 'border-red-500' : 'border-slate-200'
                }`}
              />
              <span className="absolute right-3.5 bottom-2.5 text-[12px] font-medium text-slate-400 tabular-nums pointer-events-none">
                {noiDung.length} / 3000 ký tự
              </span>
            </div>
            {errors.noiDung && (
              <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-red-600">
                {errors.noiDung}
              </p>
            )}
          </div>

          {/* MÔN HỌC & ĐÁNH DẤU QUAN TRỌNG */}
          <div>
            <label className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2">
              MÔN HỌC / NHÓM <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {SUBJECT_LIST.map((subject) => {
                const isSelected = monHoc === subject.code;
                return (
                  <button
                    key={subject.code}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setMonHoc(subject.code);
                      setErrors((prev) => ({ ...prev, monHoc: undefined }));
                    }}
                    className={`h-[40px] px-4 rounded-full text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer ${
                      isSelected ? 'border-2' : 'border border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: subject.selectedBorder,
                            backgroundColor: subject.selectedBg,
                            color: subject.badgeText,
                          }
                        : { color: subject.badgeText }
                    }
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{subject.kind === 'khac' ? subject.name : subject.code}</span>
                  </button>
                );
              })}

              <label className="inline-flex items-center gap-2 ml-0 sm:ml-3 py-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={quanTrong}
                  onChange={(e) => setQuanTrong(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#3B6FE0] focus:ring-[#3B6FE0] cursor-pointer"
                />
                <Star
                  className={`w-4 h-4 ${
                    quanTrong
                      ? 'text-[#F59E0B] fill-[#F59E0B]'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[13.5px] font-medium text-slate-700">
                  Đánh dấu quan trọng
                </span>
              </label>
            </div>
            {errors.monHoc && (
              <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-red-600">
                {errors.monHoc}
              </p>
            )}
          </div>

          {/* ĐỘ ƯU TIÊN */}
          <div>
            <span className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2">
              ĐỘ ƯU TIÊN
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PRIORITY_LIST.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={uuTien === p}
                  onClick={() => setUuTien(p)}
                  className={`h-[38px] px-4 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                    uuTien === p
                      ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          {/* HẠN NỘP (không bắt buộc) */}
          <div>
            <span className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2">
              HẠN NỘP <span className="font-medium normal-case tracking-normal text-slate-500">(không bắt buộc)</span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="date"
                value={hanNgay}
                onChange={(e) => setHanNgay(e.target.value)}
                aria-label="Ngày hạn nộp"
                className="h-[42px] px-3 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
              />
              <input
                type="time"
                value={hanGio}
                onChange={(e) => setHanGio(e.target.value)}
                aria-label="Giờ hạn nộp"
                className="h-[42px] px-3 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
              />
              {hanNgay && (
                <button
                  type="button"
                  onClick={() => {
                    setHanNgay('');
                    setHanGio('');
                  }}
                  className="h-[42px] px-3.5 rounded-[12px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Bỏ hạn nộp
                </button>
              )}
              <span className="text-[12.5px] text-slate-500">
                Để trống giờ thì tính 23:59. Hạn nộp hiện ở Bản tin hôm nay, trên lịch và nối được Google Calendar.
              </span>
            </div>
          </div>

          {/* TIẾN ĐỘ */}
          <div>
            <span className="block text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2">
              TIẾN ĐỘ
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PROGRESS_LIST.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={tienDo === p}
                  onClick={() => setTienDo(p)}
                  className={`h-[38px] px-4 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                    tienDo === p
                      ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {PROGRESS_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          {/* TAG + AI GỢI Ý TAG */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label
                htmlFor="note-tag-input"
                className="text-[12px] font-bold tracking-wider text-slate-600 uppercase"
              >
                TAG
              </label>
              <button
                type="button"
                onClick={handleSuggestTags}
                disabled={isTagAiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-[#EEF3FD] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[12.5px] font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isTagAiLoading ? 'Đang xử lý...' : 'AI gắn tag'}</span>
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-[#EEF3FD] text-[#2B5BC7] text-[12.5px] font-semibold"
                  >
                    #{tag}
                    <button
                      type="button"
                      aria-label={`Bỏ tag ${tag}`}
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      className="w-5 h-5 inline-flex items-center justify-center rounded-full hover:bg-[#DCE7FA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <input
              id="note-tag-input"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addTag(tagInput);
                  setTagInput('');
                }
              }}
              onBlur={() => {
                addTag(tagInput);
                setTagInput('');
              }}
              placeholder="Gõ tag rồi nhấn Enter, tối đa 5 tag"
              className="w-full h-[44px] px-4 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
            />

            {allTags.filter((t) => !tags.includes(t)).length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-slate-500">Tag có sẵn:</span>
                {allTags
                  .filter((t) => !tags.includes(t))
                  .slice(0, 8)
                  .map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addTag(tag)}
                      className="px-2.5 py-0.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[12px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                    >
                      #{tag}
                    </button>
                  ))}
              </div>
            )}
            {tagAiError && (
              <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-red-600">
                {tagAiError}
              </p>
            )}
          </div>

          {/* HÀNG NÚT LƯU & HỦY */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="h-[44px] px-6 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[14px] rounded-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-[44px] px-7 bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white font-semibold text-[14px] rounded-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
            >
              Lưu ghi chú
            </button>
          </div>
        </form>

        {/* Cột phải: XEM TRƯỚC & GỢI Ý */}
        <div className="flex flex-col gap-5">
          <section aria-labelledby="preview-heading">
            <h2
              id="preview-heading"
              className="text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2.5"
            >
              XEM TRƯỚC
            </h2>
            <NoteCard
              ngay={ngay}
              gio={gio}
              tieuDe={tieuDe}
              noiDung={noiDung}
              monHoc={monHoc}
              quanTrong={quanTrong}
              tags={tags}
              uuTien={uuTien}
              tienDo={tienDo}
              isPreview
            />
          </section>

          <section aria-labelledby="tips-heading">
            <h2
              id="tips-heading"
              className="text-[12px] font-bold tracking-wider text-slate-600 uppercase mb-2.5"
            >
              GỢI Ý
            </h2>
            <div className="bg-[#EEF2F9] rounded-[12px] p-4 border border-slate-200/60">
              <ul className="space-y-2 text-[13px] text-slate-600 leading-relaxed">
                <li>• Thời gian và nội dung là bắt buộc.</li>
                <li>• Chọn môn học để lọc nhanh ở thanh bên.</li>
                <li>• Ghi chú quan trọng hiện dấu ★ trên thẻ.</li>
                <li>• Bấm “Dùng giờ hiện tại” để điền nhanh.</li>
                <li>• Bấm “AI gắn tag” để AI đề xuất tag và độ ưu tiên.</li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
