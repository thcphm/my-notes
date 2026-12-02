import { useEffect, useMemo, useRef, useState } from 'react';
import { BulkTagState, CategoryManager, TagStat } from './components/CategoryManager';
import { ChatAssistant, CopilotContext, CopilotScreen, DraftNote } from './components/ChatAssistant';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Dashboard } from './components/Dashboard';
import { NoteDetailModal } from './components/NoteDetailModal';
import { NoteForm } from './components/NoteForm';
import { StudyRoom } from './components/StudyRoom';
import { AiSearchState, NoteList } from './components/NoteList';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Planner } from './components/Planner';
import { Sidebar } from './components/Sidebar';
import { DeviceSync } from './components/DeviceSync';
import { MindMap } from './components/MindMap';
import { BottomNav } from './components/BottomNav';
import { TopBar } from './components/TopBar';
import { useInPageReminders } from './utils/reminders';
import { isPhoneNow, useIsPhone } from './hooks/useIsPhone';
import { MobileHome } from './components/mobile/MobileHome';
import { MobileNoteList } from './components/mobile/MobileNoteList';
import { MobilePlanner } from './components/mobile/MobilePlanner';
import {
  CategoryFilter,
  Note,
  PRIORITY_LIST,
  Priority,
  Progress,
  cleanTag,
  getPriority,
  getProgress,
  SortOrder,
  SubjectCode,
  subjectOf,
  SubjectDef,
  getSubjectDefs,
  setSubjects,
} from './types/note';
import {
  formatDateToDisplay,
  getCurrentTimeHHMM,
  getTodayDisplayDate,
  getTodayIsoDate,
  loadLastUpdated,
  loadLogoFromStorage,
  loadNotesFromStorage,
  loadTagCatalog,
  saveLastUpdated,
  saveLogoToStorage,
  saveNotesToStorage,
  saveTagCatalog,
  loadSubjectsFromServer,
  saveSubjectsToServer,
} from './utils/storage';

/**
 * Thành phần App: Thành phần gốc quản lý toàn bộ trạng thái ứng dụng MY NOTES,
 * điều phối giữa màn hình Danh sách ghi chú (Màn hình 01) và Thêm / Sửa ghi chú (Màn hình 02),
 * đồng thời xử lý lọc, tìm kiếm, sắp xếp và lưu dữ liệu bền vững vào localStorage.
 */

type ScreenMode = 'today' | 'list' | 'form' | 'categories' | 'dashboard' | 'planner' | 'study' | 'sync';

function normalizeVietnamese(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>(() => loadNotesFromStorage());
  // Nhắc hạn nộp: đọc cài đặt; nơi không có thông báo chạy ngầm thì trình duyệt tự nhắc khi trang đang mở
  useInPageReminders(notes);
  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    loadLastUpdated()
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(() =>
    loadLogoFromStorage()
  );

  // Điện thoại mở vào màn Hôm nay; máy tính mở vào danh sách ghi chú như trước
  const [screen, setScreen] = useState<ScreenMode>(() => (isPhoneNow() ? 'today' : 'list'));
  const isPhone = useIsPhone();
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [presetDate, setPresetDate] = useState<string | null>(null);
  const [presetProgress, setPresetProgress] = useState<Progress | null>(null);
  const [returnScreen, setReturnScreen] = useState<ScreenMode>('list');
  const [detailNote, setDetailNote] = useState<Note | null>(null);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);

  const [activeCategory, setActiveCategory] = useState<CategoryFilter | null>(
    'all'
  );
  const [activeSubject, setActiveSubject] = useState<SubjectCode | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeProgress, setActiveProgress] = useState<Progress | null>(null);
  const [activePriority, setActivePriority] = useState<Priority | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tagCatalog, setTagCatalog] = useState<string[]>(() => loadTagCatalog());
  const [aiSearch, setAiSearch] = useState<AiSearchState>({
    loading: false,
    error: null,
    answer: null,
    outside: false,
  });
  const [aiResultIds, setAiResultIds] = useState<string[] | null>(null);
  const [bulk, setBulk] = useState<BulkTagState>({ running: false, done: 0, total: 0, message: null });
  const bulkCancelRef = useRef(false);

  useEffect(() => {
    saveNotesToStorage(notes);
  }, [notes]);

  const touchLastUpdated = () => {
    const today = getTodayDisplayDate();
    setLastUpdated(today);
    saveLastUpdated(today);
  };

  const handleLogoChange = (dataUrl: string | null) => {
    setLogoUrl(dataUrl);
    saveLogoToStorage(dataUrl);
  };

  // Danh sách môn học / nhóm: đọc từ máy chủ, người dùng thêm, sửa, xóa ở màn hình Quản lý danh mục
  const [subjectDefs, setSubjectDefs] = useState<SubjectDef[]>(() => getSubjectDefs());
  useEffect(() => {
    let alive = true;
    void loadSubjectsFromServer().then((defs) => {
      if (alive && defs) {
        setSubjects(defs);
        setSubjectDefs(defs);
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  const applySubjects = (defs: SubjectDef[]) => {
    setSubjects(defs);
    setSubjectDefs(defs);
    void saveSubjectsToServer(defs);
  };
  const handleAddSubject = (def: SubjectDef) => applySubjects([...subjectDefs, def]);
  const handleUpdateSubject = (code: SubjectCode, patch: Partial<SubjectDef>) =>
    applySubjects(subjectDefs.map((s) => (s.code === code ? { ...s, ...patch, code: s.code } : s)));
  const handleMoveSubject = (code: SubjectCode, dir: -1 | 1) => {
    const i = subjectDefs.findIndex((s) => s.code === code);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= subjectDefs.length) return;
    const next = [...subjectDefs];
    [next[i], next[j]] = [next[j], next[i]];
    applySubjects(next);
  };
  // Xóa môn/nhóm: các ghi chú của môn đó (kể cả đã lưu trữ) được chuyển sang môn được chọn
  const handleDeleteSubject = (code: SubjectCode, moveTo: SubjectCode | null) => {
    const affected = notes.filter((n) => n.monHoc === code);
    if (affected.length > 0) {
      if (!moveTo || moveTo === code) return;
      setNotes((prev) => prev.map((n) => (n.monHoc === code ? { ...n, monHoc: moveTo } : n)));
      touchLastUpdated();
    }
    if (activeSubject === code) setActiveSubject(null);
    applySubjects(subjectDefs.filter((s) => s.code !== code));
  };

  // Danh sách ghi chú đang hoạt động (chưa đưa vào lưu trữ)
  const allActiveNotes = useMemo(
    () => notes.filter((note) => !note.luuTru),
    [notes]
  );

  // Số lượng ghi chú theo từng môn học (tính trên các ghi chú chưa lưu trữ)
  const subjectCounts = useMemo(() => {
    const counts: Record<SubjectCode, number> = {};
    for (const s of subjectDefs) counts[s.code] = 0;
    for (const note of allActiveNotes) {
      counts[note.monHoc] = (counts[note.monHoc] ?? 0) + 1;
    }
    return counts;
  }, [allActiveNotes, subjectDefs]);

  // Danh sách tag: gồm danh mục đã lưu và mọi tag đang gắn trên ghi chú, kèm số ghi chú
  const tagStats = useMemo<TagStat[]>(() => {
    const counts = new Map<string, number>();
    for (const tag of tagCatalog) counts.set(tag, 0);
    for (const note of allActiveNotes) {
      for (const tag of note.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'vi'));
  }, [allActiveNotes, tagCatalog]);

  const clearAiSearch = () => {
    setAiResultIds(null);
    setAiSearch({ loading: false, error: null, answer: null, outside: false });
  };

  // Tìm kiếm ngữ nghĩa: gửi câu hỏi và danh sách ghi chú cho AI, nhận câu trả lời và các ghi chú liên quan
  const handleAskAi = async () => {
    const question = searchQuery.trim();
    if (!question) return;
    setAiSearch({ loading: true, error: null, answer: null, outside: false });
    setAiResultIds(null);
    try {
      const response = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          notes: allActiveNotes.map((n) => ({
            id: n.id,
            tieuDe: n.tieuDe,
            noiDung: n.noiDung,
            monHoc: n.monHoc,
            thoiGian: `${formatDateToDisplay(n.ngay)} ${n.gio}`,
            tags: n.tags ?? [],
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || typeof data?.answer !== 'string') {
        setAiSearch({ loading: false, error: 'Chưa gọi được AI, thử lại sau.', answer: null, outside: false });
        return;
      }
      // Trả lời ngoài ghi chú thì giữ nguyên danh sách, chỉ hiện câu trả lời kèm nhãn nguồn
      setAiResultIds(data.outside === true ? null : Array.isArray(data.ids) ? data.ids : []);
      setAiSearch({ loading: false, error: null, answer: data.answer, outside: data.outside === true });
      setActiveCategory('all');
      setActiveSubject(null);
      setActiveTag(null);
    } catch {
      setAiSearch({ loading: false, error: 'Chưa gọi được AI, thử lại sau.', answer: null, outside: false });
    }
  };

  const handleAddTag = (tag: string) => {
    setTagCatalog((prev) => {
      const next = prev.includes(tag) ? prev : [...prev, tag];
      saveTagCatalog(next);
      return next;
    });
  };

  const handleRenameTag = (oldTag: string, newTag: string) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.tags?.includes(oldTag)
          ? {
              ...note,
              tags: [...new Set(note.tags.map((t) => (t === oldTag ? newTag : t)))],
            }
          : note
      )
    );
    setTagCatalog((prev) => {
      const next = [...new Set(prev.map((t) => (t === oldTag ? newTag : t)))];
      if (!next.includes(newTag)) next.push(newTag);
      saveTagCatalog(next);
      return next;
    });
    if (activeTag === oldTag) setActiveTag(newTag);
    touchLastUpdated();
  };

  const handleDeleteTag = (tag: string) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.tags?.includes(tag)
          ? { ...note, tags: note.tags.filter((t) => t !== tag) }
          : note
      )
    );
    setTagCatalog((prev) => {
      const next = prev.filter((t) => t !== tag);
      saveTagCatalog(next);
      return next;
    });
    if (activeTag === tag) setActiveTag(null);
    touchLastUpdated();
  };

  // Lọc và sắp xếp danh sách ghi chú hiển thị
  const filteredAndSortedNotes = useMemo(() => {
    const todayIso = getTodayIsoDate();
    // 5 ngày qua: tính cả hôm nay và 4 ngày trước đó
    const start = new Date();
    start.setDate(start.getDate() - 4);
    const fiveDaysAgoIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const rawQuery = searchQuery.trim().toLowerCase();
    const normalizedQuery = normalizeVietnamese(rawQuery);

    // Đang xem kết quả AI: hiện đúng các ghi chú AI chọn, theo thứ tự liên quan
    if (aiResultIds) {
      return aiResultIds
        .map((id) => notes.find((note) => note.id === id))
        .filter((note): note is Note => Boolean(note));
    }

    const filtered = notes.filter((note) => {
      // Lọc theo danh mục / môn học
      if (activeSubject !== null) {
        if (note.luuTru || note.monHoc !== activeSubject) return false;
      } else if (activeCategory === 'archived') {
        if (!note.luuTru) return false;
      } else {
        if (note.luuTru) return false;
        if (activeCategory === 'today' && note.ngay !== todayIso) {
          return false;
        }
        if (activeCategory === 'last5' && (note.ngay < fiveDaysAgoIso || note.ngay > todayIso)) {
          return false;
        }
        if (activeCategory === 'important' && !note.quanTrong) {
          return false;
        }
      }

      if (activeTag && !(note.tags ?? []).includes(activeTag)) return false;
      if (activeProgress && getProgress(note) !== activeProgress) return false;
      if (activePriority && getPriority(note) !== activePriority) return false;
      if (activeDay && note.ngay !== activeDay) return false;

      // Lọc theo từ khóa tìm kiếm (tiêu đề, nội dung, mã môn, tên môn, ngày, tag)
      if (rawQuery) {
        const subjectName = subjectOf(note.monHoc).name;
        const displayDate = formatDateToDisplay(note.ngay);
        const searchableText = [
          note.tieuDe,
          note.noiDung,
          note.monHoc,
          subjectName,
          displayDate,
          note.ngay,
          note.gio,
          ...(note.tags ?? []).map((tag) => `#${tag}`),
        ]
          .join(' ')
          .toLowerCase();

        const matchesExact = searchableText.includes(rawQuery);
        const matchesNormalized =
          normalizeVietnamese(searchableText).includes(normalizedQuery);
        if (!matchesExact && !matchesNormalized) {
          return false;
        }
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const aTime = `${a.ngay}T${a.gio}`;
      const bTime = `${b.ngay}T${b.gio}`;
      return sortOrder === 'newest'
        ? bTime.localeCompare(aTime)
        : aTime.localeCompare(bTime);
    });
  }, [notes, activeCategory, activeSubject, activeTag, activeProgress, activePriority, activeDay, aiResultIds, searchQuery, sortOrder]);

  const handleSelectCategory = (category: CategoryFilter) => {
    setActiveCategory(category);
    setActiveSubject(null);
    setScreen('list');
  };

  const handleSelectSubject = (subject: SubjectCode) => {
    if (activeSubject === subject) {
      setActiveSubject(null);
      setActiveCategory('all');
    } else {
      setActiveSubject(subject);
      setActiveCategory(null);
    }
    setScreen('list');
  };

  const handleOpenCreateForm = () => {
    setEditingNote(null);
    setPresetDate(null);
    setPresetProgress(null);
    setReturnScreen(screen === 'today' || screen === 'planner' ? screen : 'list');
    setScreen('form');
  };

  // Thêm ghi chú từ một cột của chế độ Bảng: điền sẵn tiến độ của cột đó
  const handleAddWithProgress = (progress: Progress) => {
    setEditingNote(null);
    setPresetDate(null);
    setPresetProgress(progress);
    setReturnScreen('list');
    setScreen('form');
  };

  // Thêm ghi chú từ lịch: điền sẵn ngày, lưu xong quay lại lịch
  const handleAddOnDate = (isoDate: string) => {
    setEditingNote(null);
    setPresetDate(isoDate);
    setPresetProgress(null);
    setReturnScreen('planner');
    setScreen('form');
  };

  const handleOpenEditForm = (note: Note) => {
    setDetailNote(null);
    setEditingNote(note);
    if (screen !== 'form') setReturnScreen(screen);
    setScreen('form');
  };

  const handleSaveNote = (values: Omit<Note, 'id' | 'luuTru'>) => {
    if (editingNote) {
      setNotes((prev) =>
        prev.map((item) =>
          item.id === editingNote.id
            ? { ...item, ...values }
            : item
        )
      );
    } else {
      const newNote: Note = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...values,
        luuTru: false,
      };
      setNotes((prev) => [newNote, ...prev]);
      if (activeCategory === 'archived') {
        setActiveCategory('all');
        setActiveSubject(null);
      }
    }

    touchLastUpdated();
    setEditingNote(null);
    setPresetDate(null);
    setScreen(returnScreen);
    setReturnScreen('list');
  };

  // Lưu ghi chú do trợ lý AI soạn sẵn trong khung chat, lấy thời gian hiện tại
  const handleCreateFromChat = (draft: DraftNote) => {
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ngay: getTodayIsoDate(),
      gio: getCurrentTimeHHMM(),
      tieuDe: draft.tieuDe,
      noiDung: draft.noiDung,
      monHoc: draft.monHoc,
      quanTrong: draft.uuTien === 'cao',
      luuTru: false,
      tags: draft.tags,
      uuTien: draft.uuTien,
    };
    setNotes((prev) => [newNote, ...prev]);
    touchLastUpdated();
  };

  const handleUpdateNote = (id: string, patchValues: Partial<Note>) => {
    setNotes((prev) => prev.map((item) => (item.id === id ? { ...item, ...patchValues } : item)));
    touchLastUpdated();
  };

  // Nhập ghi chú từ file sao lưu: chỉ thêm ghi chú có mã chưa tồn tại, trả về số ghi chú đã thêm
  const handleImportNotes = (incoming: Note[]): number => {
    const have = new Set(notes.map((n) => n.id));
    const fresh = incoming.filter((n) => !have.has(n.id));
    if (fresh.length > 0) {
      setNotes((prev) => [...fresh, ...prev]);
      touchLastUpdated();
    }
    return fresh.length;
  };

  const untaggedNotes = allActiveNotes.filter((n) => !n.tags || n.tags.length === 0);

  // Ngữ cảnh cho trợ lý AI nổi: màn hình đang mở và ghi chú người dùng đang xem
  const copilotContext: CopilotContext = (() => {
    // Màn Hôm nay của điện thoại được trợ lý coi như màn danh sách
    const cs: CopilotScreen = screen === 'today' ? 'list' : screen;
    const openDetail = detailNote ? notes.find((n) => n.id === detailNote.id) ?? null : null;
    if (openDetail) return { screen: cs, screenLabel: cs, focusNote: openDetail, focusLabel: 'Đang xem chi tiết' };
    if (screen === 'form' && editingNote) return { screen: cs, screenLabel: cs, focusNote: editingNote, focusLabel: 'Đang sửa' };
    if (screen === 'study') {
      let studyId: string | null = null;
      try {
        studyId = JSON.parse(localStorage.getItem('my_notes_study_v1') || 'null')?.noteId ?? null;
      } catch {
        studyId = null;
      }
      const studyNote = studyId ? notes.find((n) => n.id === studyId && !n.luuTru) ?? null : null;
      if (studyNote) return { screen: cs, screenLabel: cs, focusNote: studyNote, focusLabel: 'Đang học' };
    }
    return { screen: cs, screenLabel: cs, focusNote: null, focusLabel: '' };
  })();

  // AI gắn tag hàng loạt: gọi lần lượt từng ghi chú chưa có tag, dừng được giữa chừng
  const handleBulkTag = async () => {
    const targets = untaggedNotes;
    if (targets.length === 0 || bulk.running) return;
    bulkCancelRef.current = false;
    setBulk({ running: true, done: 0, total: targets.length, message: null });
    let ok = 0;
    let failed = 0;
    const available = tagStats.map((t) => t.tag);
    for (let i = 0; i < targets.length; i += 1) {
      if (bulkCancelRef.current) break;
      const target = targets[i];
      try {
        const response = await fetch('/api/ai/suggest-tags', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: target.tieuDe, content: target.noiDung, available }),
        });
        const data = await response.json();
        if (response.ok && Array.isArray(data?.tags) && data.tags.length > 0) {
          const tags = (data.tags as string[]).map(cleanTag).filter(Boolean).slice(0, 3);
          for (const tag of tags) if (!available.includes(tag)) available.push(tag);
          handleUpdateNote(target.id, {
            tags,
            ...(target.uuTien || !PRIORITY_LIST.includes(data.uuTien) ? {} : { uuTien: data.uuTien }),
          });
          ok += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
      setBulk({ running: true, done: i + 1, total: targets.length, message: null });
    }
    setBulk({
      running: false,
      done: 0,
      total: 0,
      message: `Đã gắn tag cho ${ok} ghi chú${failed ? `, ${failed} ghi chú chưa gắn được` : ''}${bulkCancelRef.current ? ' (đã dừng giữa chừng)' : ''}.`,
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingNote) return;
    const targetId = deletingNote.id;
    setNotes((prev) => prev.filter((item) => item.id !== targetId));
    if (detailNote?.id === targetId) {
      setDetailNote(null);
    }
    setDeletingNote(null);
    touchLastUpdated();
  };

  const handleToggleArchive = (note: Note) => {
    setNotes((prev) =>
      prev.map((item) =>
        item.id === note.id ? { ...item, luuTru: !item.luuTru } : item
      )
    );
    setDetailNote(null);
    touchLastUpdated();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveSubject(null);
    setActiveCategory('all');
    setActiveTag(null);
    setActiveProgress(null);
    setActivePriority(null);
    setActiveDay(null);
    clearAiSearch();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6FA] text-[#111827]">
      <TopBar logoUrl={logoUrl} onLogoChange={handleLogoChange} onOpenMenu={() => setMenuOpen(true)} />

      <div className="flex-1 flex flex-col min-[900px]:flex-row">
        <Sidebar
          activeCategory={screen === 'today' || screen === 'categories' || screen === 'dashboard' || screen === 'planner' || screen === 'study' || screen === 'sync' ? null : activeCategory}
          activeSubject={screen === 'today' || screen === 'categories' || screen === 'dashboard' || screen === 'planner' || screen === 'study' || screen === 'sync' ? null : activeSubject}
          subjectCounts={subjectCounts}
          activeNoteCount={allActiveNotes.length}
          lastUpdated={lastUpdated}
          onSelectCategory={handleSelectCategory}
          onSelectSubject={handleSelectSubject}
          isCategoryManagerOpen={screen === 'categories'}
          onOpenCategoryManager={() => setScreen('categories')}
          isDashboardOpen={screen === 'dashboard'}
          onOpenDashboard={() => setScreen('dashboard')}
          isPlannerOpen={screen === 'planner'}
          onOpenPlanner={() => setScreen('planner')}
          isStudyOpen={screen === 'study'}
          onOpenStudy={() => setScreen('study')}
          isSyncOpen={screen === 'sync'}
          onOpenSync={() => setScreen('sync')}
          mobileOpen={menuOpen}
          onCloseMobile={() => setMenuOpen(false)}
        />

        <main
          className="flex-1 p-4 min-[900px]:p-8 min-w-0 max-[899px]:pb-[calc(96px+env(safe-area-inset-bottom))]"
          style={isPhone && (screen === 'today' || screen === 'list' || screen === 'planner') ? { background: 'var(--m-bg)' } : undefined}
        >
          {isPhone && screen === 'today' ? (
            <MobileHome
              notes={notes}
              onOpenDetail={(note) => setDetailNote(note)}
              onChangeProgress={(note, progress) => handleUpdateNote(note.id, { tienDo: progress })}
              onShowList={(progress) => {
                handleResetFilters();
                setActiveProgress(progress);
                setScreen('list');
                window.scrollTo(0, 0);
              }}
              onAdd={handleOpenCreateForm}
            />
          ) : isPhone && screen === 'list' ? (
            <MobileNoteList
              notes={filteredAndSortedNotes}
              totalActive={allActiveNotes.length}
              searchQuery={searchQuery}
              onSearchChange={(value) => {
                setSearchQuery(value);
                if (aiResultIds || aiSearch.answer || aiSearch.error) clearAiSearch();
              }}
              activeCategory={activeCategory}
              onSelectCategory={handleSelectCategory}
              activeSubject={activeSubject}
              onSelectSubject={(code) => {
                setActiveSubject(code);
                setActiveCategory(code ? null : 'all');
              }}
              activeProgress={activeProgress}
              onSelectProgress={setActiveProgress}
              activePriority={activePriority}
              onSelectPriority={setActivePriority}
              activeTag={activeTag}
              onSelectTag={setActiveTag}
              activeDay={activeDay}
              onSelectDay={setActiveDay}
              tagStats={tagStats}
              sortOrder={sortOrder}
              onSortChange={setSortOrder}
              onOpenDetail={(note) => setDetailNote(note)}
              onChangeProgress={(note, progress) => handleUpdateNote(note.id, { tienDo: progress })}
              onVoiceSave={handleCreateFromChat}
              onReset={handleResetFilters}
            />
          ) : isPhone && screen === 'planner' ? (
            <MobilePlanner
              notes={notes}
              onOpenDetail={(note) => setDetailNote(note)}
              onAddOnDate={handleAddOnDate}
              onChangeProgress={(note, progress) => handleUpdateNote(note.id, { tienDo: progress })}
            />
          ) : screen === 'list' || screen === 'today' ? (
            <NoteList
              notes={filteredAndSortedNotes}
              allActiveNotes={allActiveNotes}
              searchQuery={searchQuery}
              sortOrder={sortOrder}
              activeCategory={activeCategory}
              activeSubject={activeSubject}
              onSearchChange={(value) => {
                setSearchQuery(value);
                if (aiResultIds || aiSearch.answer || aiSearch.error) clearAiSearch();
              }}
              onSortChange={setSortOrder}
              onAddNew={handleOpenCreateForm}
              onAddWithProgress={handleAddWithProgress}
              onEditNote={handleOpenEditForm}
              onDeleteNote={(note) => setDeletingNote(note)}
              onViewDetail={(note) => setDetailNote(note)}
              onResetFilters={handleResetFilters}
              tagStats={tagStats}
              activeTag={activeTag}
              onSelectTag={setActiveTag}
              aiSearch={aiSearch}
              onAskAi={() => window.dispatchEvent(new CustomEvent('copilot:ask', { detail: { text: searchQuery } }))}
              onVoiceSave={handleCreateFromChat}
              onClearAi={clearAiSearch}
              activeProgress={activeProgress}
              onSelectProgress={setActiveProgress}
              activePriority={activePriority}
              onSelectPriority={setActivePriority}
              activeDay={activeDay}
              onSelectDay={setActiveDay}
              allNotes={notes}
              onChangeProgress={(note, progress) => handleUpdateNote(note.id, { tienDo: progress })}
            />
          ) : screen === 'planner' ? (
            <Planner
              notes={notes}
              onBack={() => setScreen('list')}
              onOpenDetail={(note) => setDetailNote(note)}
              onAddOnDate={handleAddOnDate}
              onUpdate={handleUpdateNote}
            />
          ) : screen === 'study' ? (
            <StudyRoom
              notes={notes}
              onBack={() => setScreen('list')}
              onOpenDetail={(note) => setDetailNote(note)}
              onUpdate={handleUpdateNote}
            />
          ) : screen === 'sync' ? (
            <DeviceSync onBack={() => setScreen('list')} />
          ) : screen === 'dashboard' ? (
            <Dashboard notes={notes} onBack={() => setScreen('list')} />
          ) : screen === 'categories' ? (
            <CategoryManager
              tagStats={tagStats}
              subjectCounts={subjectCounts}
              subjectDefs={subjectDefs}
              allNotes={notes}
              onAddSubject={handleAddSubject}
              onUpdateSubject={handleUpdateSubject}
              onMoveSubject={handleMoveSubject}
              onDeleteSubject={handleDeleteSubject}
              onAddTag={handleAddTag}
              onRenameTag={handleRenameTag}
              onDeleteTag={handleDeleteTag}
              onBack={() => setScreen('list')}
              notes={notes}
              onImportNotes={handleImportNotes}
              bulk={bulk}
              untaggedCount={untaggedNotes.length}
              onBulkTag={handleBulkTag}
              onCancelBulk={() => {
                bulkCancelRef.current = true;
              }}
            />
          ) : (
            <NoteForm
              key={editingNote?.id ?? 'new-note'}
              editingNote={editingNote}
              initialDate={presetDate}
              initialProgress={presetProgress}
              allTags={tagStats.map((t) => t.tag)}
              onSave={handleSaveNote}
              onCancel={() => {
                setEditingNote(null);
                setPresetDate(null);
                setScreen(returnScreen);
                setReturnScreen('list');
              }}
            />
          )}
        </main>
      </div>

      <NoteDetailModal
        note={detailNote ? (notes.find((n) => n.id === detailNote.id) ?? null) : null}
        onUpdate={handleUpdateNote}
        onClose={() => setDetailNote(null)}
        onEdit={handleOpenEditForm}
        onDelete={(note) => setDeletingNote(note)}
        onToggleArchive={handleToggleArchive}
      />

      <MindMap notes={notes} onOpenNote={(note) => setDetailNote(note)} />

      <ConfirmDialog
        note={deletingNote}
        onCancel={() => setDeletingNote(null)}
        onConfirm={handleConfirmDelete}
      />

      <ChatAssistant
        notes={notes}
        context={copilotContext}
        onCreateNote={handleCreateFromChat}
        onOpenNote={(note) => setDetailNote(note)}
        onUpdateNote={handleUpdateNote}
        onGoScreen={(next: CopilotScreen) => {
          setDetailNote(null);
          setScreen(next);
        }}
      />

      <BottomNav
        current={screen}
        onGo={(next) => {
          setDetailNote(null);
          if (next === 'list') handleResetFilters();
          setScreen(next);
          window.scrollTo(0, 0);
        }}
        onAdd={handleOpenCreateForm}
      />

      <OfflineIndicator />
    </div>
  );
}
