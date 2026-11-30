import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import {
  Note,
  PRIORITY_LABEL,
  PRIORITY_LIST,
  PROGRESS_LABEL,
  PROGRESS_LIST,
  Priority,
  Progress,
  SUBJECT_LIST,
  getPriority,
  getProgress,
} from '../types/note';
import { formatDateToDisplay, getTodayIsoDate } from '../utils/storage';

/**
 * Thành phần Dashboard (Màn hình Thống kê): tổng hợp ghi chú theo môn, độ ưu tiên, tag và theo tuần,
 * tiến độ việc cần làm, nhật ký sử dụng do máy chủ ghi lại, và nhận xét do AI viết từ chính các số liệu này.
 */

interface UsageDay {
  mo?: number;
  them?: number;
  sua?: number;
  xoa?: number;
  ai?: number;
}

interface DashboardProps {
  notes: Note[];
  onBack: () => void;
}

const PROGRESS_COLOR: Record<Progress, string> = {
  chua: 'var(--prog-chua)',
  dang: 'var(--prog-dang)',
  xong: 'var(--prog-xong)',
};

const PRIORITY_COLOR: Record<Priority, string> = {
  cao: 'var(--prio-cao)',
  'trung-binh': 'var(--prio-tb)',
  thap: 'var(--prio-thap)',
};

function isoOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Ngày thứ hai của tuần chứa ngày đã cho (dạng YYYY-MM-DD). */
function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return isoOf(date);
}

const Bar: React.FC<{ label: string; value: number; max: number; color: string; suffix?: string }> = ({
  label,
  value,
  max,
  color,
  suffix,
}) => (
  <div className="grid grid-cols-[150px_1fr_52px] items-center gap-3">
    <span className="text-[13px] font-medium text-slate-700 truncate" title={label}>
      {label}
    </span>
    <div className="h-[14px] rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
      <div
        className="h-full rounded-full"
        style={{ width: `${max > 0 ? Math.max(value > 0 ? 3 : 0, (value / max) * 100) : 0}%`, backgroundColor: color }}
      />
    </div>
    <span className="text-[13px] font-semibold text-[#111827] tabular-nums text-right">
      {value}
      {suffix ?? ''}
    </span>
  </div>
);

interface Segment {
  label: string;
  value: number;
  color: string;
}

/** Biểu đồ vòng (donut): mỗi phần là một cung, giữa vòng hiện con số chính. */
const Donut: React.FC<{ segments: Segment[]; big: string; small: string; label: string }> = ({ segments, big, small, label }) => {
  const total = segments.reduce((sum, seg) => sum + seg.value, 0);
  const R = 54;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 140 140" role="img" aria-label={label} className="w-[150px] h-[150px] shrink-0">
        <circle cx="70" cy="70" r={R} fill="none" strokeWidth="16" style={{ stroke: 'var(--chart-line)' }} />
        {total > 0 &&
          segments.map((seg) => {
            const length = (seg.value / total) * C;
            const node = (
              <circle
                key={seg.label}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                strokeWidth="16"
                strokeDasharray={`${Math.max(0, length - (length > 4 ? 2 : 0))} ${C}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
                style={{ stroke: seg.color }}
              />
            );
            offset += length;
            return node;
          })}
        <text x="70" y="68" textAnchor="middle" fontSize="24" fontWeight="700" style={{ fill: 'var(--chart-text)' }}>
          {big}
        </text>
        <text x="70" y="86" textAnchor="middle" fontSize="10.5" style={{ fill: 'var(--chart-muted)' }}>
          {small}
        </text>
      </svg>
      <ul className="flex flex-col gap-1.5 min-w-[130px]">
        {segments.map((seg) => (
          <li key={seg.label} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="inline-flex items-center gap-2 text-slate-700">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
              {seg.label}
            </span>
            <span className="font-semibold text-[#111827] tabular-nums">
              {seg.value}
              <span className="ml-1 font-medium text-slate-500">
                {total ? `${Math.round((seg.value / total) * 100)}%` : ''}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Thanh phân đoạn: một thanh ngang chia theo tỉ lệ, kèm chú giải. */
const SegmentedBar: React.FC<{ segments: Segment[]; label: string }> = ({ segments, label }) => {
  const total = segments.reduce((sum, seg) => sum + seg.value, 0);
  return (
    <div className="flex flex-col gap-3" role="img" aria-label={label}>
      <div className="flex h-[22px] rounded-full overflow-hidden bg-slate-100">
        {total > 0 &&
          segments
            .filter((seg) => seg.value > 0)
            .map((seg) => (
              <div key={seg.label} style={{ width: `${(seg.value / total) * 100}%`, backgroundColor: seg.color }} />
            ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {segments.map((seg) => (
          <div key={seg.label} className="flex flex-col">
            <span className="text-[22px] font-bold text-[#111827] tabular-nums leading-tight">{seg.value}</span>
            <span className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-600">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
              {seg.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const Dashboard: React.FC<DashboardProps> = ({ notes, onBack }) => {
  const [usage, setUsage] = useState<Record<string, UsageDay> | null>(null);
  const [insight, setInsight] = useState<string | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightError, setInsightError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/usage')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.days) setUsage(data.days);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const active = notes.filter((n) => !n.luuTru);
    const todayIso = getTodayIsoDate();
    const start = new Date();
    start.setDate(start.getDate() - 4);
    const fiveIso = isoOf(start);

    const bySubject = SUBJECT_LIST.map((s) => ({
      ...s,
      count: active.filter((n) => n.monHoc === s.code).length,
    }));
    const byPriority = PRIORITY_LIST.map((p) => ({
      key: p,
      count: active.filter((n) => getPriority(n) === p).length,
    }));
    const byProgress = PROGRESS_LIST.map((p) => ({
      key: p,
      count: active.filter((n) => getProgress(n) === p).length,
    }));
    const tagCounts = new Map<string, number>();
    for (const n of active) for (const t of n.tags ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    const byTag = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    const weekCounts = new Map<string, number>();
    for (const n of active) {
      const w = weekStart(n.ngay);
      weekCounts.set(w, (weekCounts.get(w) ?? 0) + 1);
    }
    const weeks: { start: string; count: number }[] = [];
    const sortedWeeks = [...weekCounts.keys()].sort();
    if (sortedWeeks.length > 0) {
      const [y, m, d] = sortedWeeks[0].split('-').map(Number);
      const cursor = new Date(y, m - 1, d);
      const last = sortedWeeks[sortedWeeks.length - 1];
      for (let i = 0; i < 60; i += 1) {
        const iso = isoOf(cursor);
        weeks.push({ start: iso, count: weekCounts.get(iso) ?? 0 });
        if (iso >= last) break;
        cursor.setDate(cursor.getDate() + 7);
      }
    }

    const tasks = active.flatMap((n) => n.viecCanLam ?? []);
    const days = new Set(active.map((n) => n.ngay));
    return {
      active,
      archived: notes.length - active.length,
      last5: active.filter((n) => n.ngay >= fiveIso && n.ngay <= todayIso).length,
      important: active.filter((n) => n.quanTrong).length,
      untagged: active.filter((n) => !n.tags || n.tags.length === 0).length,
      bySubject,
      byPriority,
      byProgress,
      byTag,
      weeks,
      tasksTotal: tasks.length,
      tasksDone: tasks.filter((t) => t.done).length,
      days: days.size,
      avgLength: active.length
        ? Math.round(active.reduce((sum, n) => sum + n.noiDung.length, 0) / active.length)
        : 0,
    };
  }, [notes]);

  const maxTag = Math.max(1, ...stats.byTag.map(([, c]) => c));
  const maxWeek = Math.max(1, ...stats.weeks.map((w) => w.count));
  const usageRows = usage ? Object.entries(usage).sort((a, b) => b[0].localeCompare(a[0])) : [];

  const handleInsight = async () => {
    setInsightLoading(true);
    setInsightError(null);
    try {
      const response = await fetch('/api/ai/insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stats: {
            tongGhiChu: stats.active.length,
            luuTru: stats.archived,
            trong5NgayQua: stats.last5,
            soNgayCoGhiChu: stats.days,
            theoMon: stats.bySubject.map((s) => ({ mon: s.code, soGhiChu: s.count })),
            theoDoUuTien: stats.byPriority.map((p) => ({ mucDo: PRIORITY_LABEL[p.key], soGhiChu: p.count })),
            theoTag: stats.byTag.map(([tag, count]) => ({ tag, soGhiChu: count })),
            theoTienDo: stats.byProgress.map((p) => ({ tienDo: PROGRESS_LABEL[p.key], soGhiChu: p.count })),
            chuaCoTag: stats.untagged,
            viecCanLam: { tong: stats.tasksTotal, daXong: stats.tasksDone },
          },
          notes: stats.active.map((n) => ({
            tieuDe: n.tieuDe,
            monHoc: n.monHoc,
            thoiGian: `${formatDateToDisplay(n.ngay)} ${n.gio}`,
            uuTien: PRIORITY_LABEL[getPriority(n)],
            tienDo: PROGRESS_LABEL[getProgress(n)],
            viecChuaXong: (n.viecCanLam ?? []).filter((t) => !t.done).map((t) => t.text),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || typeof data?.insight !== 'string') {
        setInsightError('Chưa gọi được AI, thử lại sau.');
        return;
      }
      setInsight(data.insight);
    } catch {
      setInsightError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setInsightLoading(false);
    }
  };

  const kpis = [
    { label: 'Ghi chú đang dùng', value: stats.active.length, note: `${stats.archived} đã lưu trữ` },
    { label: 'Trong 5 ngày qua', value: stats.last5, note: `${stats.important} ghi chú gắn sao` },
    { label: 'Ngày có ghi chú', value: stats.days, note: `trung bình ${stats.avgLength} ký tự mỗi ghi chú` },
    {
      label: 'Ghi chú đã xong',
      value: `${stats.byProgress[2].count}/${stats.active.length}`,
      note: `${stats.byProgress[1].count} đang làm, ${stats.byProgress[0].count} chưa làm`,
    },
  ];

  const chartW = 720;
  const chartH = 180;

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B5BC7] hover:underline mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Về danh sách ghi chú</span>
        </button>
        <h1 className="text-[26px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">
          Thống kê
        </h1>
        <p className="mt-1 text-[14px] text-slate-600">
          Tổng hợp ghi chú, tiến độ việc cần làm và nhật ký sử dụng ứng dụng.
        </p>
      </div>

      <div className="grid grid-cols-2 min-[900px]:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-[12px] border border-slate-200/90 px-5 py-4">
            <p className="text-[12px] font-bold tracking-wider text-slate-500 uppercase">{kpi.label}</p>
            <p className="mt-1 text-[30px] font-bold text-[#111827] tabular-nums leading-tight">{kpi.value}</p>
            <p className="text-[12.5px] text-slate-500">{kpi.note}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 min-[900px]:grid-cols-3 gap-5">
        <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3">
          <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">Tiến độ ghi chú</h2>
          <Donut
            label={`Tiến độ: ${stats.byProgress.map((p) => `${PROGRESS_LABEL[p.key]} ${p.count}`).join(', ')}`}
            big={`${stats.active.length ? Math.round((stats.byProgress[2].count / stats.active.length) * 100) : 0}%`}
            small="đã xong"
            segments={[...stats.byProgress].reverse().map((p) => ({
              label: PROGRESS_LABEL[p.key],
              value: p.count,
              color: PROGRESS_COLOR[p.key],
            }))}
          />
          <p className="text-[12.5px] text-slate-500">
            Checklist việc cần làm:{' '}
            {stats.tasksTotal ? `${stats.tasksDone}/${stats.tasksTotal} việc đã tick` : 'chưa lưu checklist nào'}.
          </p>
        </section>

        <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3">
          <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">Theo môn học</h2>
          <Donut
            label={`Theo môn học: ${stats.bySubject.map((sub) => `${sub.code} ${sub.count}`).join(', ')}`}
            big={String(stats.active.length)}
            small="ghi chú"
            segments={stats.bySubject.map((sub) => ({ label: sub.code, value: sub.count, color: sub.accentColor }))}
          />
        </section>

        <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-4">
          <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">Theo độ ưu tiên</h2>
          <SegmentedBar
            label={`Độ ưu tiên: ${stats.byPriority.map((p) => `${PRIORITY_LABEL[p.key]} ${p.count}`).join(', ')}`}
            segments={stats.byPriority.map((p) => ({ label: PRIORITY_LABEL[p.key], value: p.count, color: PRIORITY_COLOR[p.key] }))}
          />
          <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase mt-1">Tag dùng nhiều</h2>
          {stats.byTag.length === 0 ? (
            <p className="text-[13.5px] text-slate-500">Chưa có ghi chú nào gắn tag.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {stats.byTag.map(([tag, count]) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full bg-[#EEF3FD] text-[#2B5BC7] font-semibold"
                  style={{ fontSize: `${12 + Math.round((count / maxTag) * 5)}px` }}
                >
                  #{tag} <span className="font-medium opacity-70 tabular-nums">{count}</span>
                </span>
              ))}
            </div>
          )}
          {stats.untagged > 0 && <p className="text-[12.5px] text-slate-500">{stats.untagged} ghi chú chưa có tag.</p>}
        </section>
      </div>

      <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3">
        <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">
          Nhịp ghi chú theo tuần (theo ngày ghi trên ghi chú)
        </h2>
        {stats.weeks.length === 0 ? (
          <p className="text-[13.5px] text-slate-500">Chưa có ghi chú nào.</p>
        ) : (
          (() => {
            const top = 30;
            const base = chartH;
            const step = stats.weeks.length > 1 ? (chartW - 60) / (stats.weeks.length - 1) : 0;
            const points = stats.weeks.map((week, index) => ({
              x: 30 + index * step,
              y: base - (week.count / maxWeek) * (base - top),
              week,
            }));
            const line = points.map((p) => `${p.x},${p.y}`).join(' ');
            const area = `30,${base} ${line} ${points[points.length - 1].x},${base}`;
            return (
              <svg
                viewBox={`0 0 ${chartW} ${chartH + 44}`}
                role="img"
                aria-label={`Biểu đồ vùng số ghi chú theo tuần: ${stats.weeks.map((w2) => w2.count).join(', ')}`}
                className="w-full h-auto"
              >
                <defs>
                  <linearGradient id="weekFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" style={{ stopColor: 'var(--chart-main)', stopOpacity: 0.45 }} />
                    <stop offset="100%" style={{ stopColor: 'var(--chart-main)', stopOpacity: 0.02 }} />
                  </linearGradient>
                </defs>
                {[0.25, 0.5, 0.75].map((f) => (
                  <line key={f} x1="30" x2={chartW - 30} y1={base - f * (base - top)} y2={base - f * (base - top)} strokeDasharray="3 5" style={{ stroke: 'var(--chart-line)' }} />
                ))}
                <line x1="30" y1={base + 0.5} x2={chartW - 30} y2={base + 0.5} style={{ stroke: 'var(--chart-line)' }} />
                <polygon points={area} fill="url(#weekFill)" />
                <polyline points={line} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: 'var(--chart-main)' }} />
                {points.map((p) => {
                  const [, m, d] = p.week.start.split('-');
                  return (
                    <g key={p.week.start}>
                      <circle cx={p.x} cy={p.y} r={p.week.count ? 4.5 : 2.5} strokeWidth="2" style={{ fill: 'var(--chart-main)', stroke: 'var(--chart-main)' }} />
                      {p.week.count > 0 && (
                        <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="12" fontWeight="700" style={{ fill: 'var(--chart-text)' }}>
                          {p.week.count}
                        </text>
                      )}
                      <text x={p.x} y={base + 18} textAnchor="middle" fontSize="11" style={{ fill: 'var(--chart-muted)' }}>
                        {d}/{m}
                      </text>
                    </g>
                  );
                })}
                <text x="30" y={base + 38} fontSize="11" style={{ fill: 'var(--chart-faint)' }}>
                  Nhãn dưới mỗi điểm là ngày thứ hai đầu tuần.
                </text>
              </svg>
            );
          })()
        )}
      </section>

      <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">AI phân tích</h2>
          <button
            type="button"
            onClick={handleInsight}
            disabled={insightLoading || stats.active.length === 0}
            className="inline-flex items-center gap-1.5 px-4 h-[38px] rounded-[12px] bg-[#EEF3FD] hover:bg-[#DCE7FA] text-[#2B5BC7] text-[13.5px] font-semibold disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{insightLoading ? 'Đang phân tích...' : insight ? 'Phân tích lại' : 'Nhờ AI nhận xét'}</span>
          </button>
        </div>
        {insightError && (
          <p role="alert" className="text-[13px] font-medium text-red-600">
            {insightError}
          </p>
        )}
        {insight ? (
          <p className="text-[14px] text-slate-700 leading-relaxed whitespace-pre-wrap">{insight}</p>
        ) : (
          <p className="text-[13.5px] text-slate-500">
            AI đọc các số liệu ở trên và danh sách tiêu đề ghi chú, rồi viết nhận xét ngắn kèm một gợi ý.
          </p>
        )}
      </section>

      <section className="bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3">
        <h2 className="text-[12px] font-bold tracking-wider text-slate-600 uppercase">Nhật ký sử dụng</h2>
        <p className="text-[12.5px] text-slate-500">
          Máy chủ của ứng dụng tự đếm mỗi lần mở ứng dụng, thêm, sửa, xóa ghi chú và gọi AI. Chỉ có số liệu từ ngày bật tính năng này.
        </p>
        {usageRows.length === 0 ? (
          <p className="text-[13.5px] text-slate-500">Chưa có số liệu sử dụng.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th scope="col" className="py-2 pr-3 font-bold">Ngày</th>
                  <th scope="col" className="py-2 px-3 font-bold text-right">Mở ứng dụng</th>
                  <th scope="col" className="py-2 px-3 font-bold text-right">Thêm</th>
                  <th scope="col" className="py-2 px-3 font-bold text-right">Sửa</th>
                  <th scope="col" className="py-2 px-3 font-bold text-right">Xóa</th>
                  <th scope="col" className="py-2 pl-3 font-bold text-right">Gọi AI</th>
                </tr>
              </thead>
              <tbody>
                {usageRows.map(([day, row]) => (
                  <tr key={day} className="border-b border-slate-100 last:border-b-0 tabular-nums">
                    <td className="py-2 pr-3 font-medium text-[#111827]">{formatDateToDisplay(day)}</td>
                    <td className="py-2 px-3 text-right">{row.mo ?? 0}</td>
                    <td className="py-2 px-3 text-right">{row.them ?? 0}</td>
                    <td className="py-2 px-3 text-right">{row.sua ?? 0}</td>
                    <td className="py-2 px-3 text-right">{row.xoa ?? 0}</td>
                    <td className="py-2 pl-3 text-right">{row.ai ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
