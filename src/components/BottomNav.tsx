import React from 'react';
import { BarChart3, CalendarRange, GraduationCap, LayoutGrid, Plus } from 'lucide-react';

/**
 * Thành phần BottomNav: thanh điều hướng dưới cùng, chỉ hiện trên điện thoại (màn hình hẹp hơn 900px).
 * Bốn màn hình hay dùng và nút Thêm ghi chú ở giữa, chạm được bằng ngón cái.
 */

export type BottomNavScreen = 'list' | 'planner' | 'study' | 'dashboard';

interface BottomNavProps {
  current: string;
  onGo: (screen: BottomNavScreen) => void;
  onAdd: () => void;
}

const ITEMS: { id: BottomNavScreen; label: string; icon: React.ElementType }[] = [
  { id: 'list', label: 'Ghi chú', icon: LayoutGrid },
  { id: 'planner', label: 'Lịch', icon: CalendarRange },
  { id: 'study', label: 'Phòng học', icon: GraduationCap },
  { id: 'dashboard', label: 'Thống kê', icon: BarChart3 },
];

export const BottomNav: React.FC<BottomNavProps> = ({ current, onGo, onAdd }) => {
  const item = (it: (typeof ITEMS)[number]) => {
    const on = current === it.id;
    const Icon = it.icon;
    return (
      <button
        key={it.id}
        type="button"
        onClick={() => onGo(it.id)}
        aria-current={on ? 'page' : undefined}
        className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B6FE0] ${
          on ? 'text-[#2B5BC7]' : 'text-slate-500'
        }`}
      >
        <Icon className="w-5 h-5" aria-hidden="true" />
        <span>{it.label}</span>
      </button>
    );
  };
  return (
    <nav
      aria-label="Điều hướng chính"
      className="bottom-nav min-[900px]:hidden fixed left-0 right-0 bottom-0 z-[45] bg-white border-t border-slate-200 flex items-stretch"
      style={{ height: 'calc(62px + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {ITEMS.slice(0, 2).map(item)}
      <div className="flex-1 flex items-center justify-center">
        <button
          type="button"
          onClick={onAdd}
          aria-label="Thêm ghi chú"
          className="w-[50px] h-[50px] -mt-5 rounded-full bg-[#3B6FE0] text-white inline-flex items-center justify-center shadow-[0_6px_16px_rgba(59,111,224,0.35)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
        >
          <Plus className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>
      {ITEMS.slice(2).map(item)}
    </nav>
  );
};
