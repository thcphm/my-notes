import React from 'react';
import { BarChart3, CalendarRange, House, LayoutGrid, Plus } from 'lucide-react';

/**
 * Thành phần BottomNav: thanh điều hướng dưới cùng, chỉ hiện trên điện thoại (màn hình hẹp hơn 900px).
 * Hôm nay, Ghi chú, Lịch, Thống kê và nút Thêm ghi chú ở giữa, chạm được bằng ngón cái.
 * Phòng học, Danh mục và Đồng bộ nằm trong menu ở góc trên bên trái.
 */

export type BottomNavScreen = 'today' | 'list' | 'planner' | 'dashboard';

interface BottomNavProps {
  current: string;
  onGo: (screen: BottomNavScreen) => void;
  onAdd: () => void;
}

const ITEMS: { id: BottomNavScreen; label: string; icon: React.ElementType }[] = [
  { id: 'today', label: 'Hôm nay', icon: House },
  { id: 'list', label: 'Ghi chú', icon: LayoutGrid },
  { id: 'planner', label: 'Lịch', icon: CalendarRange },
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
        className="flex-1 h-full flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--m-accent)]"
        style={{ color: on ? 'var(--m-accent)' : 'var(--m-muted)' }}
      >
        <Icon className="w-[22px] h-[22px]" strokeWidth={on ? 2.4 : 1.8} aria-hidden="true" />
        <span>{it.label}</span>
      </button>
    );
  };
  return (
    <nav
      aria-label="Điều hướng chính"
      className="bottom-nav min-[900px]:hidden fixed left-0 right-0 bottom-0 z-[45] border-t flex items-stretch"
      style={{ height: 'calc(62px + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {ITEMS.slice(0, 2).map(item)}
      <div className="flex-1 flex items-center justify-center">
        <button
          type="button"
          onClick={onAdd}
          aria-label="Thêm ghi chú"
          className="m-primary w-[48px] h-[48px] !rounded-[16px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--m-accent)]"
        >
          <Plus className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {ITEMS.slice(2).map(item)}
    </nav>
  );
};
