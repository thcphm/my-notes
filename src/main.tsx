import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {installNativeApi, isNativeApp, loadDeviceSettings, syncWithPc} from './platform/native';
import {applySavedTheme, syncNotesFromServer} from './utils/storage';
import './index.css';

// Đặt chế độ giao diện đã lưu (Light mặc định, hoặc TP mode) trước khi vẽ ứng dụng
applySavedTheme();

async function start() {
  if (isNativeApp()) {
    // Ứng dụng điện thoại: dữ liệu và AI xử lý ngay trên máy; đã ghép đôi thì thử đồng bộ nhanh với máy tính
    installNativeApi();
    const s = loadDeviceSettings();
    if (s.pcAddress && s.pairCode) await syncWithPc(4000);
  } else {
    registerSW({immediate: true});
  }
  await syncNotesFromServer();
  createRoot(document.getElementById('root')!).render(<App />);
}

void start();
