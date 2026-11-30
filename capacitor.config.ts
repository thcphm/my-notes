import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Đóng gói MY NOTES thành ứng dụng Android (APK) bằng Capacitor.
 * Giao diện lấy từ bản build trong dist/. Trang chạy ở http://localhost bên trong ứng dụng
 * và được phép gọi http (không mã hóa) tới máy tính trong cùng mạng Wi-Fi để đồng bộ.
 */
const config: CapacitorConfig = {
  appId: 'com.thcphm.mynotes',
  appName: 'MY NOTES',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    backgroundColor: '#16233D',
  },
};

export default config;
