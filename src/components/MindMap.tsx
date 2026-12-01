import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { Note } from '../types/note';
import { isNativeApp } from '../platform/native';

/**
 * Sơ đồ tư duy (mindmap) từ ghi chú.
 * Mở bằng sự kiện window 'mindmap:open' với { topic, ids } (từ chi tiết ghi chú, danh sách ghi chú hoặc trợ lý).
 * AI (/api/ai/mindmap) chỉ chia ý trong ghi chú thành nhánh; ứng dụng tự xếp và vẽ sơ đồ bằng SVG.
 * Nhánh chính bấm được để mở ghi chú nguồn; tải sơ đồ về thành ảnh PNG.
 */

interface MapNode {
  label: string;
  ids?: string[];
  children: MapNode[];
}
interface MapData {
  title: string;
  branches: MapNode[];
}
export interface MindMapRequest {
  topic: string;
  ids: string[];
}

/** Mở sơ đồ tư duy từ bất kỳ đâu trong ứng dụng. */
export function openMindMap(request: MindMapRequest) {
  window.dispatchEvent(new CustomEvent<MindMapRequest>('mindmap:open', { detail: request }));
}

const MAX_NOTES = 40;
const ROW = 44;
const X1 = 210;
const X2 = 420;
const X3 = 615;

const THEMES = {
  light: {
    bg: '#F8FAFC', root: '#16233D', rootText: '#FFFFFF', box: '#FFFFFF', ink: '#111827', quiet: '#475569',
    branch: ['#3B6FE0', '#159A80', '#D97706', '#DB2777', '#0891B2', '#65A30D'], branchText: '#FFFFFF',
  },
  tp: {
    bg: '#0B1424', root: '#1D3355', rootText: '#FFFFFF', box: '#0F1A2E', ink: '#E2E8F0', quiet: '#9FB0C8',
    branch: ['#4FDCFF', '#86E28A', '#F5B14C', '#F58FB8', '#5EE0C8', '#C6E86B'], branchText: '#0B1220',
  },
};

/** Ngắt nhãn thành tối đa 2 dòng theo số ký tự. */
function wrap(text: string, max: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= max) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) return [lines[0], lines.slice(1).join(' ').slice(0, max - 1) + '…'];
  return lines;
}

interface Placed {
  level: 0 | 1 | 2 | 3;
  x: number; // mép neo: bên phải neo mép trái, bên trái neo mép phải
  y: number;
  side: 1 | -1;
  lines: string[];
  w: number;
  h: number;
  color: number;
  ids?: string[];
  parent?: number;
}

function layout(data: MapData): { nodes: Placed[]; minX: number; maxX: number; minY: number; maxY: number } {
  const nodes: Placed[] = [];
  const box = (lines: string[], level: number) => {
    const size = level === 1 ? 7.6 : level === 2 ? 7.2 : 6.6;
    const w = Math.max(...lines.map((l) => l.length)) * size + (level === 3 ? 14 : 24);
    const h = lines.length * 16 + (level === 3 ? 6 : 14);
    return { w, h };
  };
  const rootLines = wrap(data.title, 20);
  const rootBox = box(rootLines, 1);
  nodes.push({ level: 0, x: 0, y: 0, side: 1, lines: rootLines, w: rootBox.w + 16, h: rootBox.h + 8, color: -1 });
  const rows = (b: MapNode) => Math.max(1, b.children.reduce((s, c) => s + Math.max(1, c.children.length), 0));
  const half = Math.ceil(data.branches.length / 2);
  const sides: [MapNode[], 1 | -1, number][] = [
    [data.branches.slice(0, half), 1, 0],
    [data.branches.slice(half), -1, half],
  ];
  for (const [list, side, offset] of sides) {
    const total = list.reduce((s, b) => s + rows(b), 0) + Math.max(0, list.length - 1) * 0.6;
    let top = (-total * ROW) / 2;
    list.forEach((b, i) => {
      const color = (offset + i) % 6;
      const blockTop = top;
      const childYs: number[] = [];
      const branchIndex = nodes.length;
      const bLines = wrap(b.label, 18);
      const bBox = box(bLines, 1);
      nodes.push({ level: 1, x: side * X1, y: 0, side, lines: bLines, w: bBox.w, h: bBox.h, color, ids: b.ids, parent: 0 });
      let cursor = blockTop;
      for (const c of b.children) {
        const span = Math.max(1, c.children.length) * ROW;
        const cy = cursor + span / 2;
        childYs.push(cy);
        const cLines = wrap(c.label, 20);
        const cBox = box(cLines, 2);
        const childIndex = nodes.length;
        nodes.push({ level: 2, x: side * X2, y: cy, side, lines: cLines, w: cBox.w, h: cBox.h, color, parent: branchIndex });
        c.children.forEach((g, k) => {
          const gLines = wrap(g.label, 24);
          const gBox = box(gLines, 3);
          nodes.push({ level: 3, x: side * X3, y: cursor + k * ROW + ROW / 2, side, lines: gLines, w: gBox.w, h: gBox.h, color, parent: childIndex });
        });
        cursor += span;
      }
      nodes[branchIndex].y = childYs.length ? (childYs[0] + childYs[childYs.length - 1]) / 2 : blockTop + ROW / 2;
      top += rows(b) * ROW + 0.6 * ROW;
    });
  }
  let minX = 0, maxX = 0, minY = 0, maxY = 0;
  for (const n of nodes) {
    const left = n.level === 0 ? -n.w / 2 : n.side === 1 ? n.x : n.x - n.w;
    minX = Math.min(minX, left);
    maxX = Math.max(maxX, left + n.w);
    minY = Math.min(minY, n.y - n.h / 2);
    maxY = Math.max(maxY, n.y + n.h / 2);
  }
  return { nodes, minX, maxX, minY, maxY };
}

const MindMapSvg = React.forwardRef<SVGSVGElement, { data: MapData; scale: number; onOpenIds: (ids: string[]) => void }>(
  ({ data, scale, onOpenIds }, ref) => {
    const theme = document.documentElement.dataset.theme === 'tp' ? THEMES.tp : THEMES.light;
    const { nodes, minX, maxX, minY, maxY } = useMemo(() => layout(data), [data]);
    const pad = 28;
    const vw = maxX - minX + pad * 2;
    const vh = maxY - minY + pad * 2;
    const font = getComputedStyle(document.body).fontFamily || 'Inter, Arial, sans-serif';
    const left = (n: Placed) => (n.level === 0 ? -n.w / 2 : n.side === 1 ? n.x : n.x - n.w);
    // điểm nối: mép ngoài của nút cha và mép trong của nút con
    const outer = (n: Placed, side: 1 | -1) => (n.level === 0 ? (side * n.w) / 2 : n.side === 1 ? n.x + n.w : n.x - n.w);
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${minX - pad} ${minY - pad} ${vw} ${vh}`}
        width={vw * scale}
        height={vh * scale}
        style={{ fontFamily: font, display: 'block' }}
        role="img"
        aria-label={`Sơ đồ tư duy ${data.title}`}
      >
        <rect x={minX - pad} y={minY - pad} width={vw} height={vh} fill={theme.bg} />
        {nodes.map((n, i) => {
          if (n.parent === undefined) return null;
          const p = nodes[n.parent];
          const x1 = outer(p, n.side);
          const x2 = n.x;
          const mid = (x1 + x2) / 2;
          return (
            <path
              key={`l${i}`}
              d={`M ${x1} ${p.y} C ${mid} ${p.y}, ${mid} ${n.y}, ${x2} ${n.y}`}
              fill="none"
              stroke={theme.branch[n.color]}
              strokeWidth={n.level === 1 ? 3 : n.level === 2 ? 2 : 1.4}
              strokeOpacity={n.level === 3 ? 0.7 : 1}
            />
          );
        })}
        {nodes.map((n, i) => {
          const x = left(n);
          const y = n.y - n.h / 2;
          const color = n.color >= 0 ? theme.branch[n.color] : theme.root;
          const fill = n.level === 0 ? theme.root : n.level === 1 ? color : n.level === 2 ? theme.box : 'none';
          const text = n.level === 0 ? theme.rootText : n.level === 1 ? theme.branchText : n.level === 2 ? theme.ink : theme.quiet;
          const size = n.level <= 1 ? 13.5 : n.level === 2 ? 12.5 : 11.5;
          const clickable = n.level === 1 && n.ids && n.ids.length > 0;
          return (
            <g
              key={`n${i}`}
              onClick={clickable ? () => onOpenIds(n.ids!) : undefined}
              style={clickable ? { cursor: 'pointer' } : undefined}
            >
              {clickable && <title>Bấm để mở ghi chú nguồn</title>}
              {n.level < 3 && (
                <rect
                  x={x}
                  y={y}
                  width={n.w}
                  height={n.h}
                  rx={n.level === 0 ? 14 : n.level === 1 ? 10 : 8}
                  fill={fill}
                  stroke={n.level === 2 ? color : 'none'}
                  strokeWidth={1.5}
                />
              )}
              {n.lines.map((line, k) => (
                <text
                  key={k}
                  x={n.level === 0 ? 0 : n.side === 1 ? x + (n.level === 3 ? 6 : 12) : x + n.w - (n.level === 3 ? 6 : 12)}
                  y={n.y + (k - (n.lines.length - 1) / 2) * 16 + 4.5}
                  textAnchor={n.level === 0 ? 'middle' : n.side === 1 ? 'start' : 'end'}
                  fontSize={size}
                  fontWeight={n.level <= 1 ? 700 : n.level === 2 ? 600 : 400}
                  fill={text}
                >
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    );
  }
);
MindMapSvg.displayName = 'MindMapSvg';

async function downloadPng(svg: SVGSVGElement, name: string) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const vb = svg.viewBox.baseVal;
  clone.setAttribute('width', String(vb.width * 2));
  clone.setAttribute('height', String(vb.height * 2));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = vb.width * 2;
    canvas.height = vb.height * 2;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `so-do-tu-duy-${name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ghi-chu'}.png`;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface MindMapProps {
  notes: Note[];
  onOpenNote: (note: Note) => void;
}

export const MindMap: React.FC<MindMapProps> = ({ notes, onOpenNote }) => {
  const [request, setRequest] = useState<MindMapRequest | null>(null);
  const [data, setData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const native = isNativeApp();

  // Vẽ xong thì thu nhỏ cho vừa bề ngang khung (không phóng to quá cỡ thật); nút +/- vẫn chỉnh tiếp được
  useEffect(() => {
    if (!data) return;
    const id = requestAnimationFrame(() => {
      const svg = svgRef.current;
      const box = boxRef.current;
      if (!svg || !box) return;
      const vb = svg.viewBox.baseVal;
      const fit = Math.min((box.clientWidth - 24) / vb.width, (box.clientHeight - 24) / vb.height, 1);
      setScale(Math.max(0.35, +fit.toFixed(2)));
    });
    return () => cancelAnimationFrame(id);
  }, [data]);

  const sourceNotes = useMemo(() => {
    if (!request) return [];
    const byId = new Map(notes.map((n) => [n.id, n]));
    return request.ids.map((id) => byId.get(id)).filter((n): n is Note => !!n).slice(0, MAX_NOTES);
  }, [request, notes]);

  const generate = async (req: MindMapRequest, list: Note[]) => {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const response = await fetch('/api/ai/mindmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: req.topic,
          notes: list.map((n) => ({ id: n.id, tieuDe: n.tieuDe, noiDung: n.noiDung, monHoc: n.monHoc, tags: n.tags ?? [] })),
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(json?.branches)) {
        setError(typeof json?.error === 'string' ? json.error : 'Chưa gọi được AI, thử lại sau.');
        return;
      }
      setData({ title: json.title, branches: json.branches });
    } catch {
      setError('Chưa gọi được AI, thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const onOpen = (e: Event) => {
      const req = (e as CustomEvent<MindMapRequest>).detail;
      if (!req) return;
      setRequest(req);
    };
    window.addEventListener('mindmap:open', onOpen);
    return () => window.removeEventListener('mindmap:open', onOpen);
  }, []);

  // Mở yêu cầu mới thì gọi AI một lần
  useEffect(() => {
    if (!request) return;
    if (!sourceNotes.length) {
      setData(null);
      setError('Chưa có ghi chú nào để vẽ sơ đồ.');
      return;
    }
    void generate(request, sourceNotes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  useEffect(() => {
    if (!request) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRequest(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request]);

  if (!request) return null;
  const close = () => setRequest(null);
  const usedIds = new Set(data?.branches.flatMap((b) => b.ids ?? []) ?? []);
  const used = sourceNotes.filter((n) => usedIds.has(n.id));

  const toolBtn =
    'inline-flex items-center justify-center gap-1.5 h-[34px] px-2.5 rounded-[9px] border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 disabled:opacity-50 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-2 min-[700px]:p-6" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mindmap-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1200px] h-full max-h-[92vh] bg-white rounded-[14px] border border-slate-200 shadow-xl flex flex-col overflow-hidden"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2 id="mindmap-title" className="text-[18px] font-bold text-[#111827] truncate">
              Sơ đồ tư duy: {request.topic}
            </h2>
            <p className="text-[12.5px] text-slate-500 mt-0.5">
              AI chia ý trong {sourceNotes.length} ghi chú thành nhánh, không thêm kiến thức ngoài ghi chú.
              {request.ids.length > MAX_NOTES ? ` Dùng ${MAX_NOTES} ghi chú đầu danh sách.` : ''} Bấm nhánh màu để mở ghi chú nguồn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={toolBtn} onClick={() => setScale((s) => Math.max(0.4, +(s - 0.15).toFixed(2)))} aria-label="Thu nhỏ sơ đồ" disabled={!data}>
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button type="button" className={toolBtn} onClick={() => setScale((s) => Math.min(2, +(s + 0.15).toFixed(2)))} aria-label="Phóng to sơ đồ" disabled={!data}>
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button type="button" className={toolBtn} onClick={() => void generate(request, sourceNotes)} disabled={loading || !sourceNotes.length}>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Vẽ lại</span>
            </button>
            {!native && (
              <button type="button" className={toolBtn} onClick={() => svgRef.current && void downloadPng(svgRef.current, request.topic)} disabled={!data}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Tải ảnh PNG</span>
              </button>
            )}
            <button type="button" className={toolBtn} onClick={close}>
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Đóng</span>
            </button>
          </div>
        </div>

        <div ref={boxRef} className="flex-1 overflow-auto bg-slate-50">
          {loading && <p className="p-6 text-[14px] text-slate-600" aria-live="polite">AI đang đọc ghi chú và chia ý thành nhánh...</p>}
          {error && !loading && (
            <p role="alert" className="p-6 text-[14px] font-medium text-red-600">
              {error}
            </p>
          )}
          {data && !loading && (
            <div className="w-max min-w-full p-3 flex justify-center">
              <MindMapSvg
                ref={svgRef}
                data={data}
                scale={scale}
                onOpenIds={(ids) => {
                  const note = notes.find((n) => n.id === ids[0]);
                  if (note) {
                    close();
                    onOpenNote(note);
                  }
                }}
              />
            </div>
          )}
        </div>

        {data && used.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center gap-1.5">
            <span className="text-[12.5px] font-semibold text-slate-600 mr-1">Ghi chú nguồn</span>
            {used.slice(0, 12).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  close();
                  onOpenNote(n);
                }}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[12px] font-medium text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] max-w-[240px] truncate"
              >
                {n.tieuDe || 'Ghi chú không tiêu đề'}
              </button>
            ))}
            {used.length > 12 && <span className="text-[12px] text-slate-500">và {used.length - 12} ghi chú khác</span>}
          </div>
        )}
      </div>
    </div>
  );
};
