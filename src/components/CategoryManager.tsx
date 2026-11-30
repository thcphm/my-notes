import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Download, Pencil, Plus, Sparkles, Tag, Trash2, Upload, X } from 'lucide-react';
import { Note, SUBJECTS, SubjectCode, cleanTag, SUBJECT_COLOR_COUNT, SubjectDef, SubjectKind, cleanSubjectCode } from '../types/note';

/**
 * Thành phần CategoryManager (Màn hình 04): Cài đặt / quản lý danh mục.
 * Thêm, sửa (tên, màu, loại), sắp xếp, xóa môn học hoặc nhóm ngoài học tập; xóa môn còn ghi chú thì chuyển ghi chú sang môn khác.
 * Thêm, đổi tên, xóa tag.
 * Đổi tên hoặc xóa một tag sẽ áp dụng cho mọi ghi chú đang gắn tag đó.
 */

interface AiConfig {
  models: string[];
  temperature: number;
  systemInstruction: string;
  tasks: { name: string; instruction: string }[];
  hasKey: boolean;
}

export interface BulkTagState {
  running: boolean;
  done: number;
  total: number;
  message: string | null;
}

export interface TagStat {
  tag: string;
  count: number;
}

interface CategoryManagerProps {
  tagStats: TagStat[];
  subjectCounts: Record<SubjectCode, number>;
  subjectDefs: SubjectDef[];
  allNotes: Note[];
  onAddSubject: (def: SubjectDef) => void;
  onUpdateSubject: (code: SubjectCode, patch: Partial<SubjectDef>) => void;
  onMoveSubject: (code: SubjectCode, dir: -1 | 1) => void;
  onDeleteSubject: (code: SubjectCode, moveTo: SubjectCode | null) => void;
  onAddTag: (tag: string) => void;
  onRenameTag: (oldTag: string, newTag: string) => void;
  onDeleteTag: (tag: string) => void;
  onBack: () => void;
  notes: Note[];
  onImportNotes: (incoming: Note[]) => number;
  bulk: BulkTagState;
  untaggedCount: number;
  onBulkTag: () => void;
  onCancelBulk: () => void;
}

export const CategoryManager: React.FC<CategoryManagerProps> = ({
  tagStats,
  subjectCounts,
  subjectDefs,
  allNotes,
  onAddSubject,
  onUpdateSubject,
  onMoveSubject,
  onDeleteSubject,
  onAddTag,
  onRenameTag,
  onDeleteTag,
  onBack,
  notes,
  onImportNotes,
  bulk,
  untaggedCount,
  onBulkTag,
  onCancelBulk,
}) => {
  const [newTag, setNewTag] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [aiConfig, setAiConfig] = useState<AiConfig | null>(null);
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  // Môn học / nhóm
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subKind, setSubKind] = useState<SubjectKind>('hoc');
  const [subColor, setSubColor] = useState(4);
  const [subError, setSubError] = useState<string | null>(null);
  const [subEditing, setSubEditing] = useState<string | null>(null);
  const [subEditName, setSubEditName] = useState('');
  const [subEditKind, setSubEditKind] = useState<SubjectKind>('hoc');
  const [subEditColor, setSubEditColor] = useState(0);
  const [subDeleting, setSubDeleting] = useState<string | null>(null);
  const [subMoveTo, setSubMoveTo] = useState('');
  const noteCountAll = (code: string) => allNotes.filter((n) => n.monHoc === code).length;

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const name = subName.trim().slice(0, 40);
    const code = cleanSubjectCode(subCode || (subKind === 'khac' ? name : ''));
    if (!name) {
      setSubError('Nhập tên môn học hoặc nhóm.');
      return;
    }
    if (!code) {
      setSubError('Nhập mã môn, ví dụ COM110. Nhóm ngoài học tập có thể để trống mã.');
      return;
    }
    if (subjectDefs.some((x) => x.code === code)) {
      setSubError(`Mã ${code} đã có trong danh sách.`);
      return;
    }
    if (subjectDefs.length >= 20) {
      setSubError('Tối đa 20 môn học và nhóm.');
      return;
    }
    onAddSubject({ code, name, kind: subKind, color: subColor });
    setSubCode('');
    setSubName('');
    setSubError(null);
    setSubColor((subColor + 1) % SUBJECT_COLOR_COUNT);
  };

  const colorPicker = (value: number, onPick: (i: number) => void, label: string) => (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label}>
      {Array.from({ length: SUBJECT_COLOR_COUNT }, (_, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`Màu ${i + 1}`}
          onClick={() => onPick(i)}
          className={`w-7 h-7 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] ${
            value === i ? 'ring-2 ring-offset-2 ring-slate-500' : ''
          }`}
          style={{ backgroundColor: `var(--pal-${i})` }}
        />
      ))}
    </div>
  );

  const handleExport = () => {
    const today = new Date();
    const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const blob = new Blob([JSON.stringify({ app: 'MY NOTES', exportedAt: today.toISOString(), notes }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `my-notes-sao-luu-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setDataMessage(`Đã xuất ${notes.length} ghi chú ra file my-notes-sao-luu-${stamp}.json.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list: unknown[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.notes) ? parsed.notes : [];
      const valid = list.filter((n): n is Note => {
        const v = n as Record<string, unknown>;
        return (
          Boolean(n) &&
          typeof v.id === 'string' &&
          typeof v.ngay === 'string' &&
          typeof v.gio === 'string' &&
          typeof v.noiDung === 'string' &&
          typeof v.monHoc === 'string' &&
          (v.monHoc as string).trim() !== ''
        );
      });
      if (valid.length === 0) {
        setDataMessage('File không có ghi chú hợp lệ nào.');
        return;
      }
      const added = onImportNotes(valid);
      setDataMessage(`Đã nhập ${added} ghi chú mới; bỏ qua ${valid.length - added} ghi chú đã có sẵn.`);
    } catch {
      setDataMessage('Không đọc được file. Hãy chọn file .json do nút Xuất tạo ra.');
    }
  };

  // Đọc cấu hình AI đang dùng từ máy chủ để hiển thị (chỉ xem)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setAiConfig(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const exists = (tag: string, except?: string) =>
    tagStats.some(
      (t) => t.tag.toLowerCase() === tag.toLowerCase() && t.tag !== except
    );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const tag = cleanTag(newTag);
    if (!tag) {
      setError('Nhập tên tag trước khi thêm.');
      return;
    }
    if (exists(tag)) {
      setError(`Tag #${tag} đã có trong danh sách.`);
      return;
    }
    onAddTag(tag);
    setNewTag('');
    setError(null);
  };

  const handleRename = (oldTag: string) => {
    const tag = cleanTag(editValue);
    if (!tag) {
      setError('Tên tag không được để trống.');
      return;
    }
    if (exists(tag, oldTag)) {
      setError(`Tag #${tag} đã có trong danh sách.`);
      return;
    }
    if (tag !== oldTag) onRenameTag(oldTag, tag);
    setEditing(null);
    setError(null);
  };

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B5BC7] hover:underline mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Về danh sách ghi chú</span>
        </button>
        <h1 className="text-[26px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">
          Quản lý danh mục
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          Môn học, nhóm và tag dùng để phân loại ghi chú. Đổi tên hoặc xóa tag sẽ áp
          dụng cho mọi ghi chú đang gắn tag đó.
        </p>
      </div>

      <section aria-labelledby="subjects-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="subjects-heading" className="text-[17px] font-bold text-[#111827]">
            Môn học và nhóm ({subjectDefs.length})
          </h2>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Thêm môn mới khi sang kì sau, hoặc tạo nhóm ngoài học tập (Cá nhân, Công việc, Ý tưởng...). Xóa môn còn ghi chú thì chọn môn để chuyển các ghi chú đó sang.
          </p>
        </div>

        <ul className="bg-white rounded-[12px] border border-slate-200/90 divide-y divide-slate-200/80">
          {subjectDefs.map((def, index) => {
            const meta = SUBJECTS[def.code];
            const count = noteCountAll(def.code);
            const editing = subEditing === def.code;
            const deleting = subDeleting === def.code;
            return (
              <li key={def.code} className="px-4 py-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: meta?.accentColor }} />
                    <span className="text-[14px] font-semibold text-[#111827] truncate">
                      {def.name} <span className="font-medium text-slate-500">({def.code})</span>
                    </span>
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11.5px] font-semibold">
                      {def.kind === 'hoc' ? 'Môn học' : 'Ngoài học tập'}
                    </span>
                    <span className="shrink-0 text-[12.5px] text-slate-500 tabular-nums">{count} ghi chú</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Đưa ${def.name} lên trên`} disabled={index === 0} onClick={() => onMoveSubject(def.code, -1)} className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] text-slate-600 hover:bg-slate-100`}>
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`Đưa ${def.name} xuống dưới`} disabled={index === subjectDefs.length - 1} onClick={() => onMoveSubject(def.code, 1)} className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] text-slate-600 hover:bg-slate-100`}>
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubEditing(editing ? null : def.code);
                        setSubEditName(def.name);
                        setSubEditKind(def.kind);
                        setSubEditColor(def.color);
                        setSubDeleting(null);
                      }}
                      className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] text-[#2B5BC7] hover:bg-[#EEF3FD]`}
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      disabled={subjectDefs.length <= 1}
                      onClick={() => {
                        setSubDeleting(deleting ? null : def.code);
                        setSubMoveTo(subjectDefs.find((x) => x.code !== def.code)?.code ?? '');
                        setSubEditing(null);
                      }}
                      className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] text-red-600 hover:bg-red-50`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>

                {editing && (
                  <div className="flex flex-col gap-2.5 bg-[#F6F8FD] border border-[#DCE5F8] rounded-[10px] p-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-slate-700">
                        Tên
                        <input value={subEditName} onChange={(e) => setSubEditName(e.target.value)} maxLength={40} className={`h-[40px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] w-[240px]`} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-slate-700">
                        Loại
                        <select value={subEditKind} onChange={(e) => setSubEditKind(e.target.value as SubjectKind)} className="h-[40px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]">
                          <option value="hoc">Môn học</option>
                          <option value="khac">Ngoài học tập</option>
                        </select>
                      </label>
                    </div>
                    {colorPicker(subEditColor, setSubEditColor, `Màu của ${def.name}`)}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!subEditName.trim()}
                        onClick={() => {
                          onUpdateSubject(def.code, { name: subEditName.trim().slice(0, 40), kind: subEditKind, color: subEditColor });
                          setSubEditing(null);
                        }}
                        className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lưu</span>
                      </button>
                      <button type="button" onClick={() => setSubEditing(null)} className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] border border-slate-200 bg-white text-slate-700`}>
                        Hủy
                      </button>
                    </div>
                    <p className="text-[12px] text-slate-500">Mã môn không đổi được vì ghi chú đang lưu theo mã này.</p>
                  </div>
                )}

                {deleting && (
                  <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-100 rounded-[10px] p-3 text-[13px] text-red-800">
                    {count === 0 ? (
                      <span>Xóa {def.name}? Môn này chưa có ghi chú nào.</span>
                    ) : (
                      <>
                        <span>Chuyển {count} ghi chú của {def.name} sang</span>
                        <select value={subMoveTo} onChange={(e) => setSubMoveTo(e.target.value)} aria-label="Môn nhận các ghi chú" className="h-[32px] px-2 bg-white border border-red-200 rounded-[8px] text-[13px] text-[#111827]">
                          {subjectDefs.filter((x) => x.code !== def.code).map((x) => (
                            <option key={x.code} value={x.code}>
                              {x.name} ({x.code})
                            </option>
                          ))}
                        </select>
                        <span>rồi xóa.</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSubject(def.code, count ? subMoveTo : null);
                        setSubDeleting(null);
                      }}
                      className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] bg-red-600 hover:bg-red-700 text-white`}
                    >
                      {count ? 'Chuyển và xóa' : 'Xóa'}
                    </button>
                    <button type="button" onClick={() => setSubDeleting(null)} className={`inline-flex items-center gap-1 h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] border border-red-200 bg-white text-red-700`}>
                      Hủy
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleAddSubject} className="bg-white rounded-[12px] border border-slate-200/90 p-4 flex flex-col gap-3" aria-label="Thêm môn học hoặc nhóm">
          <span className="text-[14px] font-semibold text-[#111827]">Thêm môn học hoặc nhóm</span>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-slate-700">
              Loại
              <select value={subKind} onChange={(e) => setSubKind(e.target.value as SubjectKind)} className="h-[40px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]">
                <option value="hoc">Môn học</option>
                <option value="khac">Ngoài học tập</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-slate-700">
              Mã {subKind === 'khac' && <span className="font-normal text-slate-500">(có thể để trống)</span>}
              <input
                value={subCode}
                onChange={(e) => {
                  setSubCode(cleanSubjectCode(e.target.value));
                  setSubError(null);
                }}
                placeholder={subKind === 'hoc' ? 'Ví dụ: COM110' : 'Ví dụ: CONGVIEC'}
                aria-label="Mã môn học hoặc nhóm"
                className={`h-[40px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] w-[150px] uppercase`}
              />
            </label>
            <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-slate-700">
              Tên
              <input
                value={subName}
                onChange={(e) => {
                  setSubName(e.target.value);
                  setSubError(null);
                }}
                placeholder={subKind === 'hoc' ? 'Ví dụ: Cơ sở dữ liệu' : 'Ví dụ: Công việc'}
                maxLength={40}
                aria-label="Tên môn học hoặc nhóm"
                className={`h-[40px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] w-[240px]`}
              />
            </label>
            <button type="submit" className="h-[40px] px-4 rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Thêm</span>
            </button>
          </div>
          {colorPicker(subColor, setSubColor, 'Màu của môn mới')}
          {subError && (
            <p role="alert" className="text-[12.5px] font-medium text-red-600">
              {subError}
            </p>
          )}
        </form>
      </section>

      <section aria-labelledby="tags-heading" className="flex flex-col gap-3">
        <h2
          id="tags-heading"
          className="text-[12px] font-bold tracking-wider text-slate-600 uppercase"
        >
          TAG ({tagStats.length})
        </h2>

        <form onSubmit={handleAdd} className="flex flex-col min-[900px]:flex-row gap-3">
          <div className="relative flex-1">
            <Tag
              className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={newTag}
              onChange={(e) => {
                setNewTag(e.target.value);
                setError(null);
              }}
              placeholder="Tên tag mới, ví dụ: ÔnThi"
              aria-label="Tên tag mới"
              className="w-full h-[44px] pl-11 pr-4 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
            />
          </div>
          <button
            type="submit"
            className="h-[44px] px-6 bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white font-semibold text-[14px] rounded-[12px] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm tag</span>
          </button>
        </form>
        {error && (
          <p role="alert" className="text-[12.5px] font-medium text-red-600">
            {error}
          </p>
        )}

        <div className="bg-white rounded-[12px] border border-slate-200/90 divide-y divide-slate-100">
          {tagStats.length === 0 && (
            <p className="px-5 py-6 text-[14px] text-slate-500">
              Chưa có tag nào. Thêm tag ở ô phía trên.
            </p>
          )}
          {tagStats.map(({ tag, count }) => (
            <div
              key={tag}
              className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              {editing === tag ? (
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    autoFocus
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRename(tag);
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    aria-label={`Tên mới cho tag ${tag}`}
                    className="flex-1 h-[38px] px-3 bg-white border border-slate-200 rounded-[10px] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]"
                  />
                  <button
                    type="button"
                    onClick={() => handleRename(tag)}
                    className="inline-flex items-center gap-1 px-3 h-[38px] rounded-[10px] bg-[#EAF0FC] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lưu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="inline-flex items-center gap-1 px-3 h-[38px] rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hủy</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-full bg-[#EEF3FD] text-[#2B5BC7] text-[13px] font-semibold">
                    #{tag}
                  </span>
                  <span className="text-[13px] text-slate-500 tabular-nums">
                    {count} ghi chú
                  </span>
                </div>
              )}

              {editing !== tag &&
                (confirmDelete === tag ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-slate-600">
                      Xóa tag này khỏi {count} ghi chú?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTag(tag);
                        setConfirmDelete(null);
                      }}
                      className="px-3 h-[34px] rounded-[10px] bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      Xóa tag
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="px-3 h-[34px] rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                    >
                      Giữ lại
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(tag);
                        setEditValue(tag);
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2B5BC7] rounded-md px-2 py-1 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Đổi tên</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(tag)}
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-600 rounded-md px-2 py-1 hover:bg-red-50 hover:text-red-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="data-heading" className="flex flex-col gap-3">
        <h2
          id="data-heading"
          className="text-[12px] font-bold tracking-wider text-slate-600 uppercase"
        >
          DỮ LIỆU VÀ AI HÀNG LOẠT
        </h2>
        <div className="bg-white rounded-[12px] border border-slate-200/90 divide-y divide-slate-100">
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[#111827]">Sao lưu và nhập ghi chú</p>
              <p className="text-[13px] text-slate-500">
                Xuất toàn bộ {notes.length} ghi chú ra một file .json, hoặc nhập lại từ file đã xuất. Ghi chú trùng mã sẽ được giữ nguyên.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-4 h-[40px] rounded-[12px] bg-[#EAF0FC] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[13.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Xuất file sao lưu</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-4 h-[40px] rounded-[12px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13.5px] font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-[#3B6FE0]">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Nhập từ file</span>
                <input type="file" accept="application/json,.json" onChange={handleImportFile} className="sr-only" />
              </label>
            </div>
          </div>
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[#111827]">AI gắn tag cho ghi chú chưa có tag</p>
              <p className="text-[13px] text-slate-500">
                {bulk.running
                  ? `Đang xử lý ${bulk.done}/${bulk.total} ghi chú...`
                  : untaggedCount > 0
                    ? `Còn ${untaggedCount} ghi chú chưa có tag. AI đọc lần lượt từng ghi chú, gắn tag và độ ưu tiên; bạn sửa lại được ở từng ghi chú.`
                    : 'Mọi ghi chú đều đã có tag.'}
              </p>
            </div>
            {bulk.running ? (
              <button
                type="button"
                onClick={onCancelBulk}
                className="inline-flex items-center gap-1.5 px-4 h-[40px] rounded-[12px] border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[13.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Dừng lại</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBulkTag}
                disabled={untaggedCount === 0}
                className="inline-flex items-center gap-1.5 px-4 h-[40px] rounded-[12px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:opacity-50 text-white text-[13.5px] font-semibold cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Gắn tag {untaggedCount} ghi chú</span>
              </button>
            )}
          </div>
        </div>
        {(dataMessage || bulk.message) && (
          <p role="status" className="text-[13px] font-medium text-slate-600">
            {bulk.message ?? dataMessage}
          </p>
        )}
      </section>

      <section aria-labelledby="ai-config-heading" className="flex flex-col gap-3">
        <h2
          id="ai-config-heading"
          className="text-[12px] font-bold tracking-wider text-slate-600 uppercase"
        >
          CẤU HÌNH AI
        </h2>
        {!aiConfig ? (
          <p className="bg-white rounded-[12px] border border-slate-200/90 px-5 py-4 text-[14px] text-slate-500">
            Chưa đọc được cấu hình AI từ máy chủ.
          </p>
        ) : (
          <div className="bg-white rounded-[12px] border border-slate-200/90 divide-y divide-slate-100">
            <div className="px-5 py-3 grid grid-cols-1 min-[900px]:grid-cols-[180px_1fr] gap-1">
              <span className="text-[13px] font-semibold text-slate-600">Mô hình</span>
              <span className="text-[13.5px] text-[#111827]">
                {aiConfig.models[0]}
                <span className="text-slate-500">
                  {' '}
                  (dự phòng: {aiConfig.models.slice(1).join(', ')})
                </span>
              </span>
            </div>
            <div className="px-5 py-3 grid grid-cols-1 min-[900px]:grid-cols-[180px_1fr] gap-1">
              <span className="text-[13px] font-semibold text-slate-600">Temperature</span>
              <span className="text-[13.5px] text-[#111827] tabular-nums">
                {aiConfig.temperature}
                <span className="text-slate-500">
                  {' '}
                  (thấp, để câu trả lời chính xác và nhất quán)
                </span>
              </span>
            </div>
            <div className="px-5 py-3 grid grid-cols-1 min-[900px]:grid-cols-[180px_1fr] gap-1">
              <span className="text-[13px] font-semibold text-slate-600">Khóa Gemini</span>
              <span className="text-[13.5px] text-[#111827]">
                {aiConfig.hasKey ? 'Đã đặt trên máy chủ' : 'Chưa đặt: các nút AI sẽ báo lỗi'}
              </span>
            </div>
            <div className="px-5 py-3 grid grid-cols-1 min-[900px]:grid-cols-[180px_1fr] gap-1">
              <span className="text-[13px] font-semibold text-slate-600">System Instruction</span>
              <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">
                {aiConfig.systemInstruction}
              </p>
            </div>
            <div className="px-5 py-3 grid grid-cols-1 min-[900px]:grid-cols-[180px_1fr] gap-1">
              <span className="text-[13px] font-semibold text-slate-600">Nhiệm vụ ghép thêm</span>
              <ul className="flex flex-col gap-1.5">
                {aiConfig.tasks.map((task) => (
                  <li key={task.name} className="text-[13px] text-slate-700 leading-relaxed">
                    <span className="font-semibold text-[#111827]">{task.name}: </span>
                    {task.instruction.replace('Nhiệm vụ lần này: ', '')}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
