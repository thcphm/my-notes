import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, CalendarPlus } from 'lucide-react';
import { Note, getProgress } from '../types/note';
import { REMINDER_OPTIONS, type ReminderKey, planReminders } from '../core/reminder-core';
import { downloadIcs, formatDue, parseDue } from '../utils/deadline';
import { browserNotifyAllowed, loadReminders, saveReminderOffsets, useReminderState } from '../utils/reminders';
import { isNativeApp, rescheduleReminders } from '../platform/native';
import { type NotifyPermission, notifyPermission, requestNotifyPermission } from '../platform/notify';

/**
 * Khung "Nhắc hạn nộp" trong trang Lịch và kế hoạch:
 * chọn nhắc trước 1 tuần, 1 ngày, 1 giờ; cho biết máy sẽ nhắc bằng cách nào; lần nhắc gần nhất;
 * và xuất mọi hạn nộp chưa xong ra file lịch .ics (lời nhắc trong file theo đúng các mốc đã chọn).
 */

interface ReminderPanelProps {
  notes: Note[];
}

export const ReminderPanel: React.FC<ReminderPanelProps> = ({ notes }) => {
  const reminders = useReminderState();
  const native = isNativeApp();
  const [phonePermission, setPhonePermission] = useState<NotifyPermission>('unsupported');
  const [browserAllowed, setBrowserAllowed] = useState(browserNotifyAllowed());

  useEffect(() => {
    void loadReminders();
    if (native) void notifyPermission().then(setPhonePermission);
  }, [native]);

  const upcomingDue = useMemo(() => {
    const now = Date.now();
    return notes.filter((n) => {
      const due = parseDue(n.hanNop);
      return !n.luuTru && getProgress(n) !== 'xong' && due && due.getTime() > now;
    });
  }, [notes]);

  const next = useMemo(() => {
    const now = Date.now();
    return planReminders(upcomingDue, reminders).find((r) => r.at > now) ?? null;
  }, [upcomingDue, reminders]);

  const toggle = (key: ReminderKey) => {
    const on = reminders.offsets.includes(key);
    const offsets = REMINDER_OPTIONS.map((o) => o.key).filter((k) => (k === key ? !on : reminders.offsets.includes(k)));
    void saveReminderOffsets(offsets);
  };

  const askPhone = async () => {
    const p = await requestNotifyPermission();
    setPhonePermission(p);
    if (p === 'granted') rescheduleReminders();
  };

  const askBrowser = async () => {
    if (typeof Notification === 'undefined') return;
    const p = await Notification.requestPermission();
    setBrowserAllowed(p === 'granted');
  };

  const off = reminders.offsets.length === 0;

  let how: React.ReactNode;
  if (off) {
    how = 'Đang tắt nhắc. Chọn ít nhất một mốc để bật lại.';
  } else if (reminders.background === 'windows') {
    how = 'Windows hiện thông báo kể cả khi đã đóng cửa sổ MY NOTES, miễn là máy tính đang bật.';
  } else if (reminders.background === 'phone') {
    how =
      phonePermission === 'granted' ? (
        'Điện thoại hiện thông báo kể cả khi đã tắt ứng dụng.'
      ) : (
        <>
          Điện thoại chưa cho MY NOTES hiện thông báo.{' '}
          <button type="button" onClick={askPhone} className="font-semibold text-[#2B5BC7] underline cursor-pointer">
            Cho phép thông báo
          </button>
        </>
      );
  } else {
    how = browserAllowed ? (
      'Trình duyệt hiện thông báo khi trang MY NOTES đang mở.'
    ) : (
      <>
        Bản này chỉ nhắc được khi trang đang mở.{' '}
        <button type="button" onClick={askBrowser} className="font-semibold text-[#2B5BC7] underline cursor-pointer">
          Bật thông báo trình duyệt
        </button>
      </>
    );
  }

  return (
    <section
      aria-labelledby="reminder-heading"
      className="bg-white border border-slate-200 rounded-[14px] px-4 py-3.5 flex flex-col min-[900px]:flex-row min-[900px]:items-center gap-3 min-[900px]:gap-5"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <span
          aria-hidden="true"
          className={`mt-0.5 shrink-0 ${off ? 'text-slate-400' : 'text-[#2B5BC7]'}`}
        >
          {off ? <BellOff className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
        </span>
        <div className="min-w-0">
          <h2 id="reminder-heading" className="text-[15px] font-bold text-[#111827]">
            Nhắc hạn nộp
          </h2>
          <p className="text-[13px] text-slate-600 leading-snug">{how}</p>
          {!off && (
            <p className="mt-0.5 text-[12.5px] text-slate-500 tabular-nums">
              {next
                ? `Lần nhắc tới: ${formatDue(new Date(next.at))}, ${next.title.replace(/^Hạn nộp: /, '')}`
                : upcomingDue.length
                  ? 'Các mốc nhắc của hạn sắp tới đã qua.'
                  : 'Chưa có hạn nộp nào sắp tới.'}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Nhắc trước hạn" className="flex flex-wrap gap-1.5">
          {REMINDER_OPTIONS.map((o) => {
            const on = reminders.offsets.includes(o.key);
            return (
              <button
                key={o.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(o.key)}
                className={`h-[34px] px-3 rounded-full border text-[13px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  on ? 'border-[#3B6FE0] bg-[#EEF3FD] text-[#2B5BC7]' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        {!native && (
          <button
            type="button"
            disabled={upcomingDue.length === 0}
            onClick={() => downloadIcs(upcomingDue, reminders.offsets, 'my-notes-han-nop.ics')}
            title="Tải một file lịch gồm mọi hạn nộp chưa xong, mở bằng Outlook, Lịch Windows, Google Calendar hoặc điện thoại"
            className="h-[34px] px-3 rounded-[10px] bg-[#2B5BC7] hover:bg-[#244FB0] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
          >
            <CalendarPlus className="w-4 h-4" aria-hidden="true" />
            <span>Xuất {upcomingDue.length} hạn nộp ra lịch</span>
          </button>
        )}
      </div>
    </section>
  );
};
