import React, { useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ThemeMode, applyTheme, loadTheme } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

/**
 * Thành phần TopBar: Thanh điều hướng trên cùng màu xanh navy đậm (#16233D),
 * chứa ô trắng tải ảnh logo từ máy, tên ứng dụng "MY NOTES" và thông tin sinh viên.
 */

// Vị trí và nhịp nhấp nháy của sao trong rãnh nút ngày/đêm
const STARS: { left: number; top: number; tw: number; td: number }[] = [
  { left: 34, top: 6, tw: 2.4, td: 0 },
  { left: 42, top: 17, tw: 3.1, td: 0.6 },
  { left: 28, top: 22, tw: 2.8, td: 1.1 },
  { left: 50, top: 9, tw: 3.6, td: 0.3 },
  { left: 22, top: 12, tw: 2.2, td: 1.4 },
];

interface TopBarProps {
  logoUrl: string | null;
  onLogoChange: (dataUrl: string | null) => void;
  onOpenMenu?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ logoUrl, onLogoChange, onOpenMenu }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());

  const chooseTheme = (mode: ThemeMode) => {
    setTheme(mode);
    applyTheme(mode);
  };

  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLogoChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
    // Reset input để có thể chọn lại cùng một tệp nếu muốn
    e.target.value = '';
  };

  return (
    <header
      className="bg-[#16233D] text-white h-[60px] min-[900px]:h-[68px] px-3 min-[900px]:px-6 flex items-center justify-between gap-2 min-[900px]:gap-4 shrink-0 sticky top-0 min-[900px]:static z-[40]"
      style={{ paddingTop: 'env(safe-area-inset-top)', boxSizing: 'content-box' }}
    >
      <div className="flex items-center gap-2 min-[900px]:gap-3.5 min-w-0">
        {onOpenMenu && (
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Mở menu danh mục và môn học"
            className="min-[900px]:hidden w-10 h-10 -ml-1 inline-flex items-center justify-center rounded-[10px] hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
        <div className="relative group shrink-0 hidden min-[640px]:flex items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Chọn tệp ảnh logo"
          />
          <button
            type="button"
            onClick={handleTriggerUpload}
            title="Bấm để tải ảnh logo từ máy"
            aria-label="Tải ảnh logo từ máy"
            className="w-[108px] h-[44px] bg-white rounded-[6px] flex items-center justify-center overflow-hidden border border-white/20 hover:ring-2 hover:ring-[#3B6FE0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition cursor-pointer"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo cá nhân"
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <span className="sr-only">Tải ảnh logo từ máy</span>
            )}
          </button>
          {logoUrl && (
            <button
              type="button"
              onClick={() => onLogoChange(null)}
              title="Xóa logo"
              aria-label="Xóa logo"
              className="ml-1.5 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-slate-200 flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              <span>Xóa logo</span>
            </button>
          )}
        </div>

        <div className="flex flex-col leading-tight min-w-0">
          <span className="text-[17px] min-[900px]:text-[19px] font-bold tracking-tight text-white whitespace-nowrap">
            MY NOTES
          </span>
          <span className="hidden min-[400px]:block text-[11px] font-medium tracking-wider text-slate-300 uppercase whitespace-nowrap">
            GHI CHÚ CÁ NHÂN
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 min-[900px]:gap-3 shrink-0">
        {/* Nút ngày/đêm: ban ngày là chế độ Sáng (Light), ban đêm là chế độ Tối (TP mode) */}
        <span className="hidden min-[1100px]:inline text-[12px] font-medium text-slate-300 whitespace-nowrap">
          {theme === 'tp' ? 'Tối (TP mode)' : 'Sáng'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={theme === 'tp'}
          aria-label="Chế độ tối"
          title={theme === 'tp' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối (TP mode)'}
          onClick={() => chooseTheme(theme === 'tp' ? 'light' : 'tp')}
          className="theme-toggle"
        >
          <span aria-hidden="true" className="sky" />
          <span aria-hidden="true" className="sky-night" />
          {STARS.map((st) => (
            <span
              key={`${st.left}-${st.top}`}
              aria-hidden="true"
              className="star"
              style={{ left: st.left, top: st.top, '--tw': `${st.tw}s`, '--td': `${st.td}s` } as React.CSSProperties}
            />
          ))}
          <span aria-hidden="true" className="shooting" />
          <span aria-hidden="true" className="crescent" />
          <span aria-hidden="true" className="cloud c2" />
          <span aria-hidden="true" className="cloud c1" />
          <span aria-hidden="true" className="knob">
            <i />
            <i />
            <i />
          </span>
        </button>
        <PWAInstallButton />
        <span className="hidden sm:inline-block text-[12.5px] font-medium text-slate-200 tracking-wide whitespace-nowrap">
          PHAM TRI THUC - PI05946
        </span>
        <div
          aria-label="Sinh viên"
          className="hidden min-[480px]:flex w-9 h-9 rounded-full bg-[#2B3B58] border border-white/15 items-center justify-center text-[12px] font-bold text-white shrink-0"
        >
          SV
        </div>
      </div>
    </header>
  );
};
