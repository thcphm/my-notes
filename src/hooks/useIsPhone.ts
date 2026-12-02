import { useSyncExternalStore } from 'react';

/**
 * Cho biết màn hình đang hẹp hơn 900px (điện thoại, hoặc cửa sổ thu nhỏ).
 * Dưới mốc này ứng dụng dùng các màn hình riêng cho điện thoại: Hôm nay, Ghi chú, Lịch.
 */
const QUERY = '(max-width: 899px)';

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export function isPhoneNow(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches;
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, isPhoneNow, () => false);
}
