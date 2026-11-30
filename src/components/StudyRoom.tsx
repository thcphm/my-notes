import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward, Star } from 'lucide-react';
import { Note, getProgress, subjectOf } from '../types/note';
import { formatDateToDisplay, getTodayIsoDate } from '../utils/storage';

/**
 * Thành phần StudyRoom (Phòng học): chỗ ngồi học với chính các ghi chú.
 * - Hẹn giờ tập trung kiểu Pomodoro (25/5, 50/10, 15/3), xong một phiên được một sao.
 * - Chọn một ghi chú để học: xem nội dung, tick việc cần làm của ghi chú đó.
 * - Cảnh nền vẽ bằng canvas: Đêm mưa, Trời sao, Sắp sáng và các cảnh trong public/study-scenes.js
 *   (mã cảnh lấy từ Phòng Học trên trang cá nhân của tác giả).
 * - Âm nền: Mưa và Lofi là file thu sẵn trong public/sounds, Quạt trần và Sóng biển tạo bằng Web Audio.
 * - Lịch tháng: ngày nào có phiên tập trung thì sáng lên.
 * Số sao, lịch phiên và cảnh đã chọn lưu trong trình duyệt này.
 */

interface StudyRoomProps {
  notes: Note[];
  onBack: () => void;
  onOpenDetail: (note: Note) => void;
  onUpdate: (id: string, patchValues: Partial<Note>) => void;
}

interface StudyData {
  stars: number;
  days: Record<string, number>;
  focus: number;
  rest: number;
  noteId: string | null;
  scene: string;
}

const STORE_KEY = 'my_notes_study_v1';
const PRESETS: { focus: number; rest: number }[] = [
  { focus: 25, rest: 5 },
  { focus: 50, rest: 10 },
  { focus: 15, rest: 3 },
];
const MESSAGES = [
  'Có công mài sắt, có ngày nên kim.',
  'Đi một ngày đàng, học một sàng khôn.',
  'Học thầy không tày học bạn.',
  'Nước chảy đá mòn.',
  'Kiến tha lâu cũng đầy tổ.',
  'Muốn biết phải hỏi, muốn giỏi phải học.',
  'Thất bại là mẹ thành công.',
];

function loadData(): StudyData {
  const base: StudyData = { stars: 0, days: {}, focus: 25, rest: 5, noteId: null, scene: 'mua' };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        ...base,
        ...raw,
        days: raw.days && typeof raw.days === 'object' ? raw.days : {},
      };
    }
  } catch {
    // Bỏ qua dữ liệu hỏng
  }
  return base;
}

/** Trạng thái đồng hồ giữ ngoài component để rời màn hình rồi quay lại vẫn chạy tiếp. */
const clock: { phase: 'focus' | 'rest'; running: boolean; endAt: number; leftMs: number | null } = {
  phase: 'focus',
  running: false,
  endAt: 0,
  leftMs: null,
};

/* ---------- Âm thanh: tiếng chuông báo hết giờ và âm nền, đều tạo bằng Web Audio ---------- */
let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
const ambient: Record<string, { gain: GainNode; max: number }> = {};

function getAudio(): AudioContext {
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new Ctor();
    const size = audioCtx.sampleRate * 3;
    noiseBuffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < size; i += 1) channel[i] = Math.random() * 2 - 1;
  }
  void audioCtx.resume();
  return audioCtx;
}

function chime(): void {
  try {
    const ctx = getAudio();
    [659, 784, 1047].forEach((freq, index) => {
      const at = ctx.currentTime + index * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.16, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 1.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 1.4);
    });
  } catch {
    // Trình duyệt không cho phát âm thanh thì bỏ qua
  }
}

const SOUNDS: { id: string; name: string; type: BiquadFilterType; freq: number; max: number; wave?: boolean; file?: string; length?: number }[] = [
  { id: 'mua', name: 'Mưa', type: 'lowpass', freq: 7500, max: 1.4, file: '/sounds/rain.mp3' },
  { id: 'lofi', name: 'Lofi', type: 'lowpass', freq: 12000, max: 0.4, file: '/sounds/lofi.mp3', length: 40.42 },
  { id: 'quat', name: 'Quạt trần', type: 'lowpass', freq: 320, max: 0.8 },
  { id: 'song', name: 'Sóng biển', type: 'bandpass', freq: 520, max: 0.6, wave: true },
];

/* Âm thu sẵn chỉ tải khi kéo thanh lần đầu. Bỏ một đoạn rất ngắn ở hai đầu file MP3 để vòng lặp liền. */
const fileBuffers: Record<string, Promise<AudioBuffer>> = {};
function loadSound(id: string, file: string): Promise<AudioBuffer> {
  if (!fileBuffers[id]) {
    fileBuffers[id] = fetch(file)
      .then((res) => {
        if (!res.ok) throw new Error(`sound ${res.status}`);
        return res.arrayBuffer();
      })
      .then((bytes) => getAudio().decodeAudioData(bytes));
  }
  return fileBuffers[id];
}

function setAmbient(id: string, value: number): void {
  const sound = SOUNDS.find((s) => s.id === id);
  if (!sound) return;
  if (!ambient[id]) {
    if (value <= 0) return;
    const ctx = getAudio();
    const src = ctx.createBufferSource();
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = sound.type;
    filter.frequency.value = sound.freq;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    if (sound.wave) {
      // Sóng biển: âm lượng lên xuống chậm như sóng vỗ
      const swell = ctx.createGain();
      swell.gain.value = 0.55;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const depth = ctx.createGain();
      depth.gain.value = 0.45;
      lfo.connect(depth);
      depth.connect(swell.gain);
      lfo.start();
      filter.connect(swell);
      swell.connect(gain);
    } else {
      filter.connect(gain);
    }
    gain.connect(ctx.destination);
    if (sound.file) {
      const edge = 0.03;
      loadSound(id, sound.file)
        .then((buffer) => {
          src.buffer = buffer;
          src.loopStart = edge;
          src.loopEnd = sound.length ? Math.min(buffer.duration, edge + sound.length) : buffer.duration - edge;
          src.start(0, edge);
        })
        .catch(() => {
          delete fileBuffers[id];
          delete ambient[id];
        });
    } else {
      src.buffer = noiseBuffer;
      src.start();
    }
    ambient[id] = { gain, max: sound.max };
  }
  const node = ambient[id];
  node.gain.gain.setTargetAtTime((value / 100) * node.max, getAudio().currentTime, 0.08);
}

/* ---------- Cảnh nền ---------- */
interface SceneApi {
  list: { id: string; name: string }[];
  has: (id: string) => boolean;
  framed: (id: string) => boolean;
  prepare: (id: string, width: number, height: number, ratio: number) => void;
  draw: (g: CanvasRenderingContext2D, id: string, now: number, dt: number) => void;
}
const BASE_SCENES = [
  { id: 'mua', name: 'Đêm mưa' },
  { id: 'sao', name: 'Trời sao' },
  { id: 'bim', name: 'Sắp sáng' },
];
let scenesLoading: Promise<SceneApi | null> | null = null;
/** Nạp mã các cảnh vẽ sẵn (public/study-scenes.js) một lần; không nạp được thì vẫn còn ba cảnh cơ bản. */
function loadScenes(): Promise<SceneApi | null> {
  const ready = (window as unknown as { StudyScenes?: SceneApi }).StudyScenes;
  if (ready) return Promise.resolve(ready);
  if (!scenesLoading) {
    scenesLoading = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = '/study-scenes.js';
      script.onload = () => resolve((window as unknown as { StudyScenes?: SceneApi }).StudyScenes ?? null);
      script.onerror = () => resolve(null);
      document.head.append(script);
    });
  }
  return scenesLoading;
}

/** Khung cảnh nền: một canvas vẽ cảnh đang chọn, nhìn qua khung cửa sổ. */
const SceneView: React.FC<{ scene: string; api: SceneApi | null }> = ({ scene, api }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = performance.now();
    let drops: { x: number; y: number; v: number; l: number }[] = [];
    let stars: { x: number; y: number; r: number; p: number }[] = [];
    const custom = Boolean(api && api.has(scene));

    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = box.width;
      H = box.height;
      canvas.width = Math.max(1, W * dpr);
      canvas.height = Math.max(1, H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops = Array.from({ length: 170 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 500 + Math.random() * 500, l: 12 + Math.random() * 20 }));
      stars = Array.from({ length: 190 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.85, r: Math.random() * 1.4 + 0.3, p: Math.random() * 6.28 }));
      if (custom && W > 0 && H > 0) api!.prepare(scene, W, H, dpr);
    };
    const windowFrame = () => {
      g.strokeStyle = 'rgba(74,97,132,.32)';
      g.lineWidth = 3;
      const m = W * 0.08;
      const top = H * 0.06;
      const bottom = H * 0.86;
      g.strokeRect(m, top, W - m * 2, bottom - top);
      g.beginPath();
      g.moveTo(W / 2, top);
      g.lineTo(W / 2, bottom);
      g.moveTo(m, H * 0.4);
      g.lineTo(W - m, H * 0.4);
      g.stroke();
      g.fillStyle = '#080e1a';
      g.fillRect(0, bottom, W, H - bottom);
      g.fillStyle = '#16233a';
      g.fillRect(0, bottom, W, 3);
    };
    const draw = (now: number, dt: number) => {
      if (W <= 0 || H <= 0) return;
      if (custom) {
        api!.draw(g, scene, now, dt);
        if (api!.framed(scene)) windowFrame();
        return;
      }
      const sky = g.createLinearGradient(0, 0, 0, H);
      if (scene === 'bim') {
        sky.addColorStop(0, '#070d1b');
        sky.addColorStop(0.62, '#11294a');
        sky.addColorStop(0.86, '#2d5a73');
      } else if (scene === 'sao') {
        sky.addColorStop(0, '#03050b');
        sky.addColorStop(1, '#0b1730');
      } else {
        sky.addColorStop(0, '#060a13');
        sky.addColorStop(1, '#0e1a2e');
      }
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      if (scene === 'sao' || scene === 'bim') {
        const fade = scene === 'bim' ? 0.4 : 1;
        for (const star of stars) {
          g.globalAlpha = fade * (0.45 + 0.45 * Math.sin(now / 900 + star.p));
          g.fillStyle = '#dfe8f3';
          g.beginPath();
          g.arc(star.x, star.y, star.r, 0, 6.29);
          g.fill();
        }
        g.globalAlpha = 1;
      }
      if (scene !== 'sao' && scene !== 'bim') {
        g.strokeStyle = 'rgba(159,211,255,.3)';
        g.lineWidth = 1;
        g.beginPath();
        for (const d of drops) {
          d.y += d.v * dt;
          d.x -= d.v * dt * 0.08;
          if (d.y > H) {
            d.y = -d.l;
            d.x = Math.random() * W * 1.1;
          }
          g.moveTo(d.x, d.y);
          g.lineTo(d.x - d.l * 0.08, d.y + d.l);
        }
        g.stroke();
      }
      windowFrame();
    };
    const loop = (now: number) => {
      draw(now, Math.min(0.05, (now - last) / 1000));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    const restart = () => {
      resize();
      if (still) draw(0, 0);
    };
    restart();
    if (!still) raf = requestAnimationFrame(loop);
    const observer = new ResizeObserver(restart);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [scene, api]);
  return <canvas ref={ref} aria-hidden="true" className="block w-full h-[240px] min-[900px]:h-[300px] rounded-[14px]" />;
};

const pad = (n: number) => String(n).padStart(2, '0');

export const StudyRoom: React.FC<StudyRoomProps> = ({ notes, onBack, onOpenDetail, onUpdate }) => {
  const [data, setData] = useState<StudyData>(() => loadData());
  const [, setTick] = useState(0);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const dataRef = useRef(data);
  dataRef.current = data;
  const [sceneApi, setSceneApi] = useState<SceneApi | null>(null);
  useEffect(() => {
    let alive = true;
    void loadScenes().then((api) => {
      if (alive) setSceneApi(api);
    });
    return () => {
      alive = false;
    };
  }, []);
  const scenes = useMemo(() => [...BASE_SCENES, ...(sceneApi?.list ?? [])], [sceneApi]);
  const sceneId = scenes.some((sc) => sc.id === data.scene) ? data.scene : 'mua';

  const save = (next: StudyData) => {
    setData(next);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua lỗi localStorage
    }
  };

  const active = useMemo(() => notes.filter((n) => !n.luuTru), [notes]);
  const note = active.find((n) => n.id === data.noteId) ?? null;

  /* ---------- Đồng hồ ---------- */
  const phaseMs = (clock.phase === 'focus' ? data.focus : data.rest) * 60000;
  const leftMs = clock.running ? Math.max(0, clock.endAt - Date.now()) : clock.leftMs ?? phaseMs;

  const finishPhase = (counted: boolean) => {
    const current = dataRef.current;
    if (clock.phase === 'focus') {
      if (counted) {
        const today = getTodayIsoDate();
        save({ ...current, stars: current.stars + 1, days: { ...current.days, [today]: (current.days[today] ?? 0) + 1 } });
      }
      clock.phase = 'rest';
    } else {
      clock.phase = 'focus';
    }
    clock.running = false;
    clock.leftMs = null;
    if (counted) chime();
    setTick((t) => t + 1);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (clock.running && Date.now() >= clock.endAt) finishPhase(true);
      else if (clock.running) setTick((t) => t + 1);
    }, 250);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleRun = () => {
    if (clock.running) {
      clock.leftMs = Math.max(0, clock.endAt - Date.now());
      clock.running = false;
    } else {
      clock.endAt = Date.now() + (clock.leftMs ?? phaseMs);
      clock.running = true;
      try {
        getAudio();
      } catch {
        // Không có âm thanh thì đồng hồ vẫn chạy
      }
    }
    setTick((t) => t + 1);
  };
  const resetClock = () => {
    clock.running = false;
    clock.leftMs = null;
    setTick((t) => t + 1);
  };
  const choosePreset = (preset: { focus: number; rest: number }) => {
    clock.running = false;
    clock.leftMs = null;
    clock.phase = 'focus';
    save({ ...data, focus: preset.focus, rest: preset.rest });
  };

  const totalSeconds = Math.ceil(leftMs / 1000);
  const shownMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const R = 96;
  const C = 2 * Math.PI * R;
  const done = phaseMs > 0 ? 1 - leftMs / phaseMs : 0;

  /* ---------- Ghi chú đang học ---------- */
  const chooseNote = (id: string) => {
    save({ ...data, noteId: id || null });
  };
  const toggleTask = (index: number) => {
    if (!note?.viecCanLam) return;
    onUpdate(note.id, { viecCanLam: note.viecCanLam.map((t, i) => (i === index ? { ...t, done: !t.done } : t)) });
  };

  /* ---------- Lịch phiên tập trung ---------- */
  const today = getTodayIsoDate();
  const monthCells = useMemo(() => {
    const first = (month.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: first }, () => null);
    for (let d = 1; d <= count; d += 1) cells.push(`${month.getFullYear()}-${pad(month.getMonth() + 1)}-${pad(d)}`);
    return cells;
  }, [month]);
  const message = MESSAGES[new Date().getDate() % MESSAGES.length];
  const cardClass = 'bg-white rounded-[12px] border border-slate-200/90 p-5 flex flex-col gap-3';
  const smallButton =
    'inline-flex items-center justify-center gap-1.5 h-[38px] px-3.5 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 disabled:opacity-50 disabled:cursor-default cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]';

  return (
    <div className="max-w-[1140px] mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2B5BC7] hover:underline mb-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Về danh sách ghi chú</span>
          </button>
          <h1 className="text-[26px] min-[900px]:text-[28px] font-bold text-[#111827] tracking-tight">Phòng học</h1>
          <p className="mt-1 text-[14px] text-slate-600">{message}</p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#111827] tabular-nums" aria-label={`${data.stars} sao, mỗi phiên tập trung xong được một sao`}>
          <Star className="w-4 h-4 text-amber-500" aria-hidden="true" />
          {data.stars} sao
        </p>
      </div>

      {/* Cảnh nền */}
      <section aria-labelledby="study-scene" className="flex flex-col gap-3">
        <SceneView scene={sceneId} api={sceneApi} />
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="study-scene" className="text-[15px] font-bold text-[#111827] mr-1">Cảnh</h2>
          {scenes.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => save({ ...data, scene: sc.id })}
              aria-pressed={sc.id === sceneId}
              className={`h-[32px] px-3 rounded-full text-[12.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                sc.id === sceneId ? 'bg-[#EAF0FC] text-[#2B5BC7]' : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
              }`}
            >
              {sc.name}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 min-[1000px]:grid-cols-[360px_1fr] gap-5 items-start">
        {/* Hẹn giờ */}
        <section aria-labelledby="study-clock" className={`${cardClass} items-center`}>
          <h2 id="study-clock" className="self-start text-[15px] font-bold text-[#111827]">Hẹn giờ</h2>
          <svg viewBox="0 0 220 220" className="w-[220px] h-[220px]" role="img" aria-label={`${clock.phase === 'focus' ? 'Tập trung' : 'Nghỉ'}, còn ${shownMinutes} phút ${seconds} giây`}>
            <circle cx="110" cy="110" r={R} fill="none" strokeWidth="10" style={{ stroke: 'var(--chart-line)' }} />
            <circle
              cx="110"
              cy="110"
              r={R}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${Math.max(0.01, (1 - done) * C)} ${C}`}
              transform="rotate(-90 110 110)"
              style={{ stroke: clock.phase === 'focus' ? 'var(--chart-main)' : 'var(--pal-1)' }}
            />
            <text x="110" y="92" textAnchor="middle" fontSize="13" style={{ fill: 'var(--chart-muted)' }}>
              {clock.phase === 'focus' ? 'Tập trung' : 'Nghỉ'}
            </text>
            <text x="110" y="132" textAnchor="middle" fontSize="42" fontWeight="700" style={{ fill: 'var(--chart-text)' }}>
              {pad(shownMinutes)}:{pad(seconds)}
            </text>
          </svg>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={toggleRun}
              className="inline-flex items-center gap-1.5 h-[40px] px-5 rounded-[12px] bg-[#3B6FE0] hover:bg-[#2F5EC9] text-white text-[13.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
            >
              {clock.running ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
              <span>{clock.running ? 'Tạm dừng' : clock.leftMs !== null ? 'Chạy tiếp' : 'Bắt đầu'}</span>
            </button>
            <button type="button" onClick={resetClock} className={smallButton}>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
            <button type="button" onClick={() => finishPhase(false)} className={smallButton}>
              <SkipForward className="w-4 h-4" aria-hidden="true" />
              <span>Bỏ qua</span>
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Chọn độ dài phiên">
            {PRESETS.map((p) => {
              const on = data.focus === p.focus && data.rest === p.rest;
              return (
                <button
                  key={p.focus}
                  type="button"
                  onClick={() => choosePreset(p)}
                  aria-pressed={on}
                  className={`h-[32px] px-3 rounded-full text-[12.5px] font-semibold tabular-nums cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                    on ? 'bg-[#EAF0FC] text-[#2B5BC7]' : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  {p.focus} / {p.rest} phút
                </button>
              );
            })}
          </div>
          <p className="text-[12.5px] text-slate-500 text-center">Xong một phiên tập trung được một sao. Bấm Bỏ qua thì không tính.</p>
        </section>

        {/* Ghi chú đang học */}
        <section aria-labelledby="study-note" className={`${cardClass} min-w-0`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="study-note" className="text-[15px] font-bold text-[#111827]">Ghi chú đang học</h2>
            {note && (
              <button type="button" onClick={() => onOpenDetail(note)} className="text-[13px] font-semibold text-[#2B5BC7] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] rounded">
                Mở ghi chú
              </button>
            )}
          </div>
          <label htmlFor="study-note-select" className="sr-only">Chọn ghi chú để học</label>
          <select
            id="study-note-select"
            value={note?.id ?? ''}
            onChange={(e) => chooseNote(e.target.value)}
            className="h-[42px] w-full min-w-0 px-3 bg-white border border-slate-200 rounded-[12px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]"
          >
            <option value="">Chọn một ghi chú để học</option>
            {active.map((n) => (
              <option key={n.id} value={n.id}>
                {n.monHoc}: {n.tieuDe || 'Ghi chú không tiêu đề'} {getProgress(n) === 'xong' ? '(đã xong)' : ''}
              </option>
            ))}
          </select>
          {!note ? (
            <p className="text-[13.5px] text-slate-500">
              Chọn ghi chú bạn định học trong phiên này. Nội dung và việc cần làm của ghi chú đó sẽ hiện ở đây.
            </p>
          ) : (
            <>
              <p className="text-[12.5px] text-slate-500 tabular-nums">
                {subjectOf(note.monHoc).name}, ghi ngày {formatDateToDisplay(note.ngay)}
              </p>
              <p className="text-[14px] text-slate-700 leading-relaxed whitespace-pre-wrap max-h-[150px] overflow-y-auto">{note.noiDung}</p>
              {note.viecCanLam && note.viecCanLam.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {note.viecCanLam.map((task, index) => (
                    <li key={`${index}-${task.text}`}>
                      <label className="flex items-start gap-2.5 text-[13.5px] text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={task.done} onChange={() => toggleTask(index)} className="mt-0.5 w-4 h-4 accent-[#3B6FE0]" />
                        <span className={task.done ? 'line-through text-slate-400' : ''}>{task.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12.5px] text-slate-500">Ghi chú này chưa có việc cần làm. Mở ghi chú và bấm AI việc cần làm để tạo.</p>
              )}
            </>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 min-[900px]:grid-cols-2 gap-5 items-start">
        {/* Âm nền */}
        <section aria-labelledby="study-sound" className={cardClass}>
          <h2 id="study-sound" className="text-[15px] font-bold text-[#111827]">Âm nền</h2>
          {SOUNDS.map((sound) => (
            <label key={sound.id} className="grid grid-cols-[90px_1fr_44px] items-center gap-3 text-[13.5px] text-slate-700">
              <span>{sound.name}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={volumes[sound.id] ?? 0}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setVolumes({ ...volumes, [sound.id]: value });
                  try {
                    setAmbient(sound.id, value);
                  } catch {
                    // Trình duyệt không hỗ trợ Web Audio
                  }
                }}
                className="w-full accent-[#3B6FE0]"
              />
              <span className="text-right tabular-nums text-slate-500">{volumes[sound.id] ?? 0}%</span>
            </label>
          ))}
          <p className="text-[12.5px] text-slate-500">Kéo thanh để bật, trộn được nhiều loại cùng lúc. Mưa và Lofi là âm thu sẵn, tải về khi kéo thanh lần đầu.</p>
        </section>

        {/* Lịch phiên tập trung */}
        <section aria-labelledby="study-days" className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="study-days" className="text-[15px] font-bold text-[#111827] tabular-nums">
              Phiên tập trung, tháng {month.getMonth() + 1}/{month.getFullYear()}
            </h2>
            <div className="flex gap-1.5">
              <button type="button" aria-label="Tháng trước" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="w-[32px] h-[32px] inline-flex items-center justify-center rounded-[8px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]">
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Tháng sau" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="w-[32px] h-[32px] inline-flex items-center justify-center rounded-[8px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]">
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[12px]">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <span key={d} className="font-semibold text-slate-500 py-1">{d}</span>
            ))}
            {monthCells.map((iso, index) =>
              iso === null ? (
                <span key={`empty-${index}`} />
              ) : (
                <span
                  key={iso}
                  title={data.days[iso] ? `${data.days[iso]} phiên` : undefined}
                  className={`h-[34px] inline-flex items-center justify-center rounded-[8px] tabular-nums ${
                    data.days[iso] ? 'bg-[#3B6FE0] text-white font-semibold' : 'text-slate-600'
                  } ${iso === today && !data.days[iso] ? 'border border-[#3B6FE0]' : ''}`}
                >
                  {Number(iso.slice(8))}
                </span>
              )
            )}
          </div>
          <p className="text-[12.5px] text-slate-500 tabular-nums">
            Ngày tô màu là ngày có phiên tập trung. Hôm nay: {data.days[today] ?? 0} phiên.
          </p>
        </section>
      </div>
    </div>
  );
};
