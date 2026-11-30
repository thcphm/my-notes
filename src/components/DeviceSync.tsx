import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, RefreshCw } from 'lucide-react';
import {
  deviceSyncInfo,
  isNativeApp,
  loadDeviceSettings,
  normalizePcAddress,
  saveDeviceSettings,
  syncWithPc,
} from '../platform/native';

/**
 * Màn hình đồng bộ giữa máy tính và điện thoại qua cùng mạng Wi-Fi.
 * Trên máy tính: hiện mã ghép đôi và địa chỉ để nhập vào điện thoại.
 * Trên điện thoại: nhập địa chỉ máy tính, mã ghép đôi, khóa Gemini, rồi bấm Đồng bộ ngay.
 */

interface DeviceSyncProps {
  onBack: () => void;
}

const fieldClass =
  'h-[44px] w-full px-3.5 rounded-[10px] border border-slate-300 bg-white text-[14.5px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-transparent';

function formatTime(ms: number | null): string {
  if (!ms) return 'Chưa đồng bộ lần nào';
  const d = new Date(ms);
  const p = (v: number) => String(v).padStart(2, '0');
  return `Lần gần nhất: ${p(d.getHours())}:${p(d.getMinutes())} ngày ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const PcPairing: React.FC = () => {
  const [info, setInfo] = useState<{ code: string; addresses: string[] } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'off'>('loading');

  const load = (method: 'GET' | 'POST') =>
    fetch('/api/sync/pairing', { method })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (res.ok && data?.code) {
          setInfo(data);
          setState('ready');
        } else setState('off');
      })
      .catch(() => setState('off'));

  useEffect(() => {
    void load('GET');
  }, []);

  if (state === 'loading') return <p className="text-[14px] text-slate-600">Đang đọc thông tin ghép đôi...</p>;
  if (state === 'off' || !info) {
    return (
      <div className="bg-white rounded-[12px] border border-slate-200/90 px-5 py-4 text-[14px] text-slate-700 leading-relaxed">
        Đồng bộ Wi-Fi chỉ bật khi mở MY NOTES bằng biểu tượng trên màn hình máy tính (file Mo-MY-NOTES.bat).
        Bản đang chạy trên Google AI Studio không đồng bộ với điện thoại.
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-[12px] border border-slate-200/90 px-5 py-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-slate-600">Mã ghép đôi</p>
            <p className="text-[30px] font-bold tracking-[0.06em] text-[#111827] tabular-nums" aria-live="polite">{info.code}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Đổi mã ghép đôi? Điện thoại đang dùng mã cũ sẽ phải nhập mã mới.')) void load('POST');
            }}
            className="h-[38px] px-3.5 rounded-[10px] border border-slate-300 text-[13.5px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            Đổi mã
          </button>
        </div>
        <div>
          <p className="text-[13px] text-slate-600">Địa chỉ máy tính trong mạng Wi-Fi</p>
          {info.addresses.length ? (
            <ul className="mt-1 flex flex-col gap-0.5">
              {info.addresses.map((a) => (
                <li key={a} className="text-[16px] font-semibold text-[#111827] tabular-nums">{a.replace(/^http:\/\//, '')}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[14px] text-slate-700">Máy tính chưa kết nối mạng.</p>
          )}
          {info.addresses.length > 1 && (
            <p className="mt-1 text-[12.5px] text-slate-500">Có nhiều địa chỉ: thường dùng địa chỉ bắt đầu bằng 192.168.</p>
          )}
        </div>
      </div>
      <ol className="list-decimal pl-5 text-[14px] text-slate-700 leading-relaxed flex flex-col gap-1">
        <li>Điện thoại và máy tính kết nối cùng một mạng Wi-Fi.</li>
        <li>Mở MY NOTES trên điện thoại, vào Đồng bộ và AI, nhập địa chỉ và mã ở trên.</li>
        <li>Lần đầu, Windows có thể hỏi cho phép Node.js dùng mạng: chọn mạng riêng (Private) rồi Cho phép.</li>
        <li>Bấm Đồng bộ ngay trên điện thoại. Ghi chú sửa sau cùng được giữ; ghi chú xóa ở một bên sẽ xóa ở bên kia.</li>
      </ol>
    </div>
  );
};

const PhoneSettings: React.FC = () => {
  const [form, setForm] = useState(loadDeviceSettings);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [info, setInfo] = useState(deviceSyncInfo);

  const save = () => {
    const next = { ...form, pcAddress: normalizePcAddress(form.pcAddress), pairCode: form.pairCode.trim().toUpperCase(), apiKey: form.apiKey.trim() };
    saveDeviceSettings(next);
    setForm(next);
    return next;
  };

  const handleSync = async () => {
    save();
    setBusy(true);
    setMessage(null);
    const result = await syncWithPc();
    setBusy(false);
    setInfo(deviceSyncInfo());
    if (result.ok) {
      setMessage({ ok: true, text: `Đã đồng bộ. Điện thoại có ${result.notes} ghi chú. Đang tải lại...` });
      window.setTimeout(() => window.location.reload(), 900);
    } else {
      setMessage({ ok: false, text: result.error });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="pc-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="pc-heading" className="text-[17px] font-bold text-[#111827]">Đồng bộ với máy tính</h2>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Trên máy tính, mở MY NOTES rồi vào Đồng bộ điện thoại để xem địa chỉ và mã. Hai máy cần cùng mạng Wi-Fi.
          </p>
        </div>
        <div className="bg-white rounded-[12px] border border-slate-200/90 px-4 py-4 flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13.5px] font-semibold text-slate-700">Địa chỉ máy tính</span>
            <input
              className={fieldClass}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="192.168.1.5:3000"
              value={form.pcAddress.replace(/^http:\/\//, '')}
              onChange={(e) => setForm({ ...form, pcAddress: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13.5px] font-semibold text-slate-700">Mã ghép đôi</span>
            <input
              className={`${fieldClass} uppercase tracking-[0.06em]`}
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder="ABCD-1234"
              maxLength={9}
              value={form.pairCode}
              onChange={(e) => setForm({ ...form, pairCode: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSync()}
              className="h-[46px] px-5 bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:opacity-60 text-white font-semibold text-[14.5px] rounded-[12px] inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{busy ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}</span>
            </button>
            <span className="text-[13px] text-slate-600 tabular-nums">{formatTime(info.lastSync)}</span>
          </div>
          {message && (
            <p role="status" className={`text-[13.5px] font-medium ${message.ok ? 'text-emerald-700' : 'text-red-700'}`}>
              {message.text}
            </p>
          )}
          <p className="text-[12.5px] text-slate-500">Mở ứng dụng khi đang cùng Wi-Fi với máy tính thì ứng dụng tự đồng bộ một lần.</p>
        </div>
      </section>

      <section aria-labelledby="key-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="key-heading" className="text-[17px] font-bold text-[#111827]">Khóa Gemini cho các chức năng AI</h2>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Trên điện thoại, AI gọi thẳng Gemini bằng khóa của bạn. Tạo khóa ở aistudio.google.com/apikey. Khóa chỉ lưu trong ứng dụng trên điện thoại này, không gửi sang máy tính.
          </p>
        </div>
        <div className="bg-white rounded-[12px] border border-slate-200/90 px-4 py-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13.5px] font-semibold text-slate-700">Khóa API</span>
            <div className="relative">
              <input
                className={`${fieldClass} pr-12`}
                type={showKey ? 'text' : 'password'}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Ẩn khóa' : 'Hiện khóa'}
                className="absolute right-1 top-1 w-[36px] h-[36px] inline-flex items-center justify-center rounded-[8px] text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                save();
                setMessage({ ok: true, text: form.apiKey.trim() ? 'Đã lưu khóa trên điện thoại.' : 'Đã xóa khóa khỏi điện thoại.' });
              }}
              className="h-[42px] px-4 rounded-[10px] border border-slate-300 text-[14px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
            >
              Lưu khóa
            </button>
            <span className="text-[13px] text-slate-600">{form.apiKey.trim() ? 'Đã có khóa' : 'Chưa có khóa: các nút AI sẽ báo lỗi'}</span>
          </div>
        </div>
      </section>
    </div>
  );
};

export const DeviceSync: React.FC<DeviceSyncProps> = ({ onBack }) => {
  const native = isNativeApp();
  return (
    <div className="max-w-[760px] mx-auto flex flex-col gap-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B5BC7] hover:underline mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Về danh sách ghi chú</span>
        </button>
        <h1 className="text-[24px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">
          {native ? 'Đồng bộ và AI' : 'Đồng bộ điện thoại'}
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          {native
            ? 'Ghi chú lưu ngay trên điện thoại, dùng được khi không có mạng. Khi cùng Wi-Fi với máy tính, bấm Đồng bộ để hai bên có cùng dữ liệu.'
            : 'Ứng dụng MY NOTES trên điện thoại lưu ghi chú riêng và đồng bộ với máy tính này qua cùng mạng Wi-Fi, không qua Internet.'}
        </p>
      </div>
      {native ? <PhoneSettings /> : <PcPairing />}
    </div>
  );
};
