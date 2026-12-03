import React from 'react';
import {
  Archive,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Clock,
  LayoutGrid,
  Settings2,
  RefreshCw,
  GraduationCap,
  Star,
} from 'lucide-react';
import { CategoryFilter, SUBJECT_LIST, SubjectCode } from '../types/note';
import { isNativeApp } from '../platform/native';
import { PROFILE_EVENT, UserProfile, loadProfile, openProfileEditor } from '../utils/profile';

/**
 * Thành phần Sidebar: Cột bên trái hiển thị 3 nhóm điều hướng và thông tin:
 * DANH MỤC, MÔN HỌC (kèm số lượng ghi chú từng môn) và THÔNG TIN cập nhật.
 * Trên điện thoại (hẹp hơn 900px) là ngăn trượt từ bên trái, mở bằng nút ba gạch ở thanh trên.
 */

interface SidebarProps {
  activeCategory: CategoryFilter | null;
  activeSubject: SubjectCode | null;
  subjectCounts: Record<SubjectCode, number>;
  activeNoteCount: number;
  lastUpdated: string;
  onSelectCategory: (category: CategoryFilter) => void;
  onSelectSubject: (subject: SubjectCode) => void;
  isCategoryManagerOpen: boolean;
  onOpenCategoryManager: () => void;
  isDashboardOpen: boolean;
  onOpenDashboard: () => void;
  isPlannerOpen: boolean;
  onOpenPlanner: () => void;
  isStudyOpen: boolean;
  onOpenStudy: () => void;
  isSyncOpen: boolean;
  onOpenSync: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  activeSubject,
  subjectCounts,
  activeNoteCount,
  lastUpdated,
  onSelectCategory,
  onSelectSubject,
  isCategoryManagerOpen,
  onOpenCategoryManager,
  isDashboardOpen,
  onOpenDashboard,
  isPlannerOpen,
  onOpenPlanner,
  isStudyOpen,
  onOpenStudy,
  isSyncOpen,
  onOpenSync,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const [profile, setProfile] = React.useState<UserProfile>(() => loadProfile());
  React.useEffect(() => {
    const onChange = (e: Event) => setProfile((e as CustomEvent<UserProfile>).detail);
    window.addEventListener(PROFILE_EVENT, onChange);
    return () => window.removeEventListener(PROFILE_EVENT, onChange);
  }, []);
  const profileLabel = [profile.ten, profile.maSo].filter(Boolean).join(' - ');

  const categories: {
    id: CategoryFilter;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'all',
      label: 'Tất cả ghi chú',
      icon: <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'today',
      label: 'Hôm nay',
      icon: <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'last5',
      label: '5 ngày qua',
      icon: <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'important',
      label: 'Quan trọng',
      icon: <Star className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'archived',
      label: 'Lưu trữ',
      icon: <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <>
    {mobileOpen && (
      <div className="min-[900px]:hidden fixed inset-0 z-[50] bg-slate-900/45" onClick={onCloseMobile} aria-hidden="true" />
    )}
    <aside
      aria-label="Thanh điều hướng danh mục và môn học"
      className={`sidebar-drawer bg-[#F8F9FC] border-r border-slate-200/90 shrink-0 flex flex-col gap-5 px-3.5 py-6 overflow-y-auto
        max-[899px]:fixed max-[899px]:inset-y-0 max-[899px]:left-0 max-[899px]:z-[55] max-[899px]:w-[280px] max-[899px]:shadow-xl max-[899px]:transition-transform max-[899px]:duration-200
        ${mobileOpen ? 'max-[899px]:translate-x-0' : 'max-[899px]:-translate-x-full'}
        min-[900px]:w-[238px]`}
      style={{ paddingTop: 'max(24px, env(safe-area-inset-top))' }}
      onClick={(e) => {
        // chọn một mục trong ngăn trượt thì đóng ngăn
        if ((e.target as HTMLElement).closest('button')) onCloseMobile?.();
      }}
    >
      {/* Nhóm 1: DANH MỤC */}
      <div>
        <h2 className="px-2.5 mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          DANH MỤC
        </h2>
        <nav className="flex flex-col gap-1.5">
          {categories.map((cat) => {
            const isActive =
              activeSubject === null && activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`relative flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer ${
                  isActive
                    ? 'bg-[#EAF0FC] text-[#2B5BC7] font-semibold'
                    : 'text-slate-700 hover:bg-slate-200/60 font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r bg-[#3B6FE0]"
                  />
                )}
                <span className={isActive ? 'text-[#3B6FE0]' : 'text-slate-500'}>
                  {cat.icon}
                </span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <hr className="border-slate-200/80 mx-2" />

      {/* Nhóm 2: MÔN HỌC */}
      <div>
        <h2 className="px-2.5 mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          MÔN HỌC &amp; NHÓM
        </h2>
        <div className="flex flex-col gap-1.5">
          {SUBJECT_LIST.map((subject) => {
            const isSelected = activeSubject === subject.code;
            const count = subjectCounts[subject.code] ?? 0;
            return (
              <button
                key={subject.code}
                type="button"
                onClick={() => onSelectSubject(subject.code)}
                className={`relative flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
                  isSelected
                    ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
                    : 'text-slate-700 hover:bg-slate-200/60 font-medium'
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r bg-[#3B6FE0]"
                  />
                )}
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: subject.accentColor }}
                  />
                  <span className="truncate">{subject.name}</span>
                </span>
                <span className="text-[12.5px] font-semibold text-slate-500 tabular-nums shrink-0">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-slate-200/80 mx-2" />

      {/* Mở màn hình thống kê và quản lý danh mục */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={onOpenPlanner}
          aria-current={isPlannerOpen ? 'page' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
            isPlannerOpen
              ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
              : 'text-slate-700 hover:bg-slate-200/60 font-medium'
          }`}
        >
          <CalendarRange className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Lịch và kế hoạch</span>
        </button>
        <button
          type="button"
          onClick={onOpenStudy}
          aria-current={isStudyOpen ? 'page' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
            isStudyOpen
              ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
              : 'text-slate-700 hover:bg-slate-200/60 font-medium'
          }`}
        >
          <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Phòng học</span>
        </button>
        <button
          type="button"
          onClick={onOpenDashboard}
          aria-current={isDashboardOpen ? 'page' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
            isDashboardOpen
              ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
              : 'text-slate-700 hover:bg-slate-200/60 font-medium'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thống kê</span>
        </button>
        <button
          type="button"
          onClick={onOpenCategoryManager}
          aria-current={isCategoryManagerOpen ? 'page' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
            isCategoryManagerOpen
              ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
              : 'text-slate-700 hover:bg-slate-200/60 font-medium'
          }`}
        >
          <Settings2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Quản lý danh mục</span>
        </button>
        <button
          type="button"
          onClick={onOpenSync}
          aria-current={isSyncOpen ? 'page' : undefined}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] cursor-pointer w-full ${
            isSyncOpen
              ? 'bg-[#EAF0FC] text-[#111827] font-semibold'
              : 'text-slate-700 hover:bg-slate-200/60 font-medium'
          }`}
        >
          <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isNativeApp() ? 'Đồng bộ và AI' : 'Đồng bộ điện thoại'}</span>
        </button>
      </div>

      <hr className="border-slate-200/80 mx-2" />

      {/* Nhóm 3: THÔNG TIN */}
      <div className="px-2.5 flex flex-row flex-wrap items-center gap-x-4 gap-y-1 min-[900px]:flex-col min-[900px]:items-start">
        <h2 className="hidden min-[900px]:block mb-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          THÔNG TIN
        </h2>
        <button
          type="button"
          onClick={openProfileEditor}
          title="Đổi tên và mã số"
          className="min-[480px]:hidden text-left text-[13px] font-medium text-[#2D5BD0] hover:underline cursor-pointer"
        >
          {profileLabel || 'Nhập tên của bạn'}
        </button>
        <p className="text-[13px] font-medium text-slate-700 tabular-nums">
          Cập nhật: {lastUpdated}
        </p>
        <p className="text-[12.5px] text-slate-500 tabular-nums">
          {activeNoteCount} ghi chú đang lưu
        </p>
      </div>
    </aside>
    </>
  );
};
