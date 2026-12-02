import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Plus } from 'lucide-react';
import { Note, Progress, getProgress, subjectOf } from '../../types/note';
import { dueInfo } from '../../utils/deadline';
import { getTodayIsoDate } from '../../utils/storage';
import { readCache, requestBriefing } from '../Briefing';
import { DUE_TONE_STYLE, MobileNoteRow } from './MobileNoteRow';

/**
 * Màn Hôm nay trên điện thoại: mở ứng dụng là thấy ngay việc cần làm.
 * - Đầu trang navy nối liền thanh trên, ghi thứ, ngày và tóm tắt bằng một câu.
 * - Thẻ tiến độ: phần trăm ghi chú đã xong và ba con số chạm được để mở danh sách đã lọc.
 * - Hạn nộp trong 14 ngày (kể cả đã quá hạn), vuốt ngang để xem hết.
 * - Gợi ý của AI (dùng chung bản tin với máy tính), việc đang làm và ghi chú hôm nay.
 */

const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

interface MobileHomeProps {
  notes: Note[];
  onOpenDetail: (note: Note) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
  onShowList: (progress: Progress | null) => void;
  onAdd: () => void;
}

export const MobileHome: React.FC<MobileHomeProps> = ({ notes, onOpenDetail, onChangeProgress, onShowList, onAdd }) => {
  const today = getTodayIsoDate();
  const now = new Date();
  const [tip, setTip] = useState<string | null>(() => readCache(today));
  const [tipLoading, setTipLoading] = useState(false);
  const [tipError, setTipError] = useState<string | null>(null);
  const asked = useRef(false);

  const data = useMemo(() => {
    const active = notes.filter((n) => !n.luuTru);
    const count = { chua: 0, dang: 0, xong: 0 } as Record<Progress, number>;
    for (const n of active) count[getProgress(n)] += 1;
    const nowMs = Date.now();
    const upcoming = active
      .map((n) => ({ note: n, due: dueInfo(n.hanNop, getProgress(n) === 'xong') }))
      .filter((x) => x.due && x.due.tone !== 'done' && x.due.date.getTime() - nowMs <= 14 * 86400000)
      .sort((a, b) => a.due!.date.getTime() - b.due!.date.getTime());
    return {
      active,
      count,
      upcoming,
      doing: active.filter((n) => getProgress(n) === 'dang'),
      todayNotes: active.filter((n) => n.ngay === today && getProgress(n) !== 'dang'),
    };
  }, [notes, today]);

  const total = data.active.length;
  const pct = total ? Math.round((data.count.xong / total) * 100) : 0;

  const loadTip = async () => {
    if (data.active.length === 0) return;
    setTipLoading(true);
    setTipError(null);
    const result = await requestBriefing(data.active, today);
    if ('text' in result) setTip(result.text);
    else setTipError(result.error);
    setTipLoading(false);
  };

  // Mở lần đầu trong ngày: tự lấy gợi ý một lần, giống Bản tin trên máy tính
  useEffect(() => {
    if (!asked.current && tip === null && data.active.length > 0) {
      asked.current = true;
      void loadTip();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.active.length]);

  const lateCount = data.upcoming.filter((u) => u.due!.tone === 'late').length;
  const summary = [
    data.count.dang ? `${data.count.dang} việc đang làm` : null,
    data.upcoming.length ? `${data.upcoming.length} hạn nộp trong 14 ngày` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const stats: { key: Progress; label: string; color: string }[] = [
    { key: 'chua', label: 'Chưa làm', color: 'var(--m-faint)' },
    { key: 'dang', label: 'Đang làm', color: 'var(--m-accent)' },
    { key: 'xong', label: 'Đã xong', color: 'var(--m-ok)' },
  ];

  return (
    <div className="m-screen">
      <section className="bg-[#16233D] px-5 pt-4 pb-16" style={{ color: 'var(--m-navy-text)' }}>
        <p className="text-[13px] font-medium" style={{ color: 'var(--m-navy-muted)' }}>
          {WEEKDAY[now.getDay()]}, {now.getDate()} tháng {now.getMonth() + 1}
        </p>
        <h1 className="m-title mt-1" style={{ color: 'var(--m-navy-text)' }}>
          {total === 0 ? 'Chưa có ghi chú nào' : summary || 'Không có việc gấp hôm nay'}
        </h1>
        {lateCount > 0 && (
          <p className="mt-1.5 text-[13px] font-medium" style={{ color: '#FFB4AE' }}>
            {lateCount} hạn nộp đã quá, xem bên dưới
          </p>
        )}
      </section>

      <div className="px-4 -mt-12 flex flex-col gap-5">
        <section aria-labelledby="m-progress" className="m-card p-4">
          <div className="flex items-baseline justify-between">
            <h2 id="m-progress" className="text-[15px] font-semibold">
              Tiến độ
            </h2>
            <span className="text-[13px] m-muted tabular-nums">
              {data.count.xong}/{total} ghi chú đã xong
            </span>
          </div>
          <p className="mt-1 text-[34px] font-bold leading-none tabular-nums">{pct}%</p>
          <div
            className="mt-3 h-2 rounded-full overflow-hidden flex gap-[2px]"
            style={{ background: 'var(--m-soft)' }}
            role="img"
            aria-label={`${data.count.xong} đã xong, ${data.count.dang} đang làm, ${data.count.chua} chưa làm`}
          >
            {total > 0 && (
              <>
                <span style={{ width: `${(data.count.xong / total) * 100}%`, background: 'var(--m-ok)' }} />
                <span style={{ width: `${(data.count.dang / total) * 100}%`, background: 'var(--m-accent)' }} />
              </>
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 -mx-2">
            {stats.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => onShowList(s.key)}
                className="px-2 py-1.5 rounded-[10px] text-left cursor-pointer active:opacity-70"
              >
                <span className="flex items-center gap-1.5 text-[12.5px] m-muted">
                  <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="block text-[20px] font-bold tabular-nums">{data.count[s.key]}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="m-due" className="-mx-4">
          <h2 id="m-due" className="m-section px-4 mb-2">
            Sắp đến hạn
          </h2>
          {data.upcoming.length === 0 ? (
            <p className="px-4 text-[14px] m-muted">Không có hạn nộp nào trong 14 ngày tới.</p>
          ) : (
            <ul className="m-hscroll pb-1">
              {data.upcoming.map(({ note, due }) => {
                const subject = subjectOf(note.monHoc);
                return (
                  <li key={note.id} className="w-[220px] flex-none">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(note)}
                      className="m-card w-full h-full p-3.5 text-left cursor-pointer flex flex-col gap-1.5"
                      style={due!.tone === 'late' ? { borderColor: 'var(--m-danger)' } : undefined}
                    >
                      <span className="text-[12px] font-semibold" style={{ color: subject.accentColor }}>
                        {subject.code}
                      </span>
                      <span className="text-[14.5px] font-semibold leading-snug line-clamp-2 min-h-[2.6em]">
                        {note.tieuDe || 'Ghi chú không tiêu đề'}
                      </span>
                      <span className="text-[12.5px] font-semibold" style={DUE_TONE_STYLE[due!.tone]}>
                        {due!.text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="m-tip" className="m-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="m-tip" className="text-[15px] font-semibold">
              Gợi ý hôm nay
            </h2>
            <button
              type="button"
              onClick={() => void loadTip()}
              disabled={tipLoading || total === 0}
              aria-label="Lấy lại gợi ý"
              className="m-iconbtn !w-9 !h-9 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${tipLoading ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
          {tipError ? (
            <p role="alert" className="mt-1.5 text-[13.5px]" style={{ color: 'var(--m-danger)' }}>
              {tipError}
            </p>
          ) : (
            <p className="mt-1.5 text-[14px] leading-relaxed whitespace-pre-wrap m-muted" aria-live="polite">
              {tip ??
                (tipLoading
                  ? 'AI đang đọc tiến độ và hạn nộp của bạn...'
                  : total === 0
                    ? 'Thêm vài ghi chú để AI gợi ý việc nên làm.'
                    : 'Chạm nút làm mới để AI gợi ý việc nên làm hôm nay.')}
            </p>
          )}
        </section>

        {data.doing.length > 0 && (
          <section aria-labelledby="m-doing">
            <div className="flex items-baseline justify-between mb-2">
              <h2 id="m-doing" className="m-section">
                Đang làm
              </h2>
              <button type="button" onClick={() => onShowList('dang')} className="text-[13px] font-semibold m-accent cursor-pointer">
                Xem tất cả
              </button>
            </div>
            <ul className="m-card overflow-hidden">
              {data.doing.slice(0, 5).map((n) => (
                <MobileNoteRow key={n.id} note={n} onOpen={onOpenDetail} onChangeProgress={onChangeProgress} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="m-today">
          <h2 id="m-today" className="m-section mb-2">
            Ghi chú hôm nay
          </h2>
          {data.todayNotes.length === 0 ? (
            <div className="m-card p-4 flex items-center justify-between gap-3">
              <p className="text-[14px] m-muted">Hôm nay chưa ghi gì.</p>
              <button type="button" onClick={onAdd} className="m-primary h-10 px-4 inline-flex items-center gap-1.5 text-[14px]">
                <Plus className="w-4 h-4" aria-hidden="true" />
                Ghi chú mới
              </button>
            </div>
          ) : (
            <ul className="m-card overflow-hidden">
              {data.todayNotes.map((n) => (
                <MobileNoteRow key={n.id} note={n} onOpen={onOpenDetail} onChangeProgress={onChangeProgress} />
              ))}
            </ul>
          )}
        </section>
        <p className="text-center text-[12px] m-faint pb-2">Vuốt một dòng sang phải để đánh dấu xong.</p>
      </div>
    </div>
  );
};
