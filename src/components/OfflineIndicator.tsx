import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Thành phần OfflineIndicator: Thông báo nhẹ khi thiết bị mất kết nối mạng,
 * giúp người dùng biết ghi chú vẫn được lưu cục bộ bình thường.
 */

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-[12px] bg-amber-600 px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Chế độ ngoại tuyến — Ghi chú vẫn được lưu trên máy.</span>
    </div>
  );
};
