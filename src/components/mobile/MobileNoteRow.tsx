import React, { useRef, useState } from 'react';
import { Check, Flag } from 'lucide-react';
import { Note, PROGRESS_LABEL, Progress, getPriority, getProgress, subjectOf } from '../../types/note';
import { DueTone, dueInfo } from '../../utils/deadline';
import { formatDateToDisplay } from '../../utils/storage';

/**
 * Một dòng ghi chú trên điện thoại.
 * - Vòng tiến độ bên trái: chạm để chuyển Chưa làm, Đang làm, Đã xong.
 * - Vuốt dòng sang phải để đánh dấu xong (hoặc mở lại nếu đã xong).
 * - Chạm vào phần còn lại để mở chi tiết.
 */

export const DUE_TONE_STYLE: Record<DueTone, React.CSSProperties> = {
  late: { color: 'var(--m-danger)' },
  today: { color: 'var(--m-warn)' },
  soon: { color: 'var(--m-warn)' },
  later: { color: 'var(--m-muted)' },
  done: { color: 'var(--m-ok)' },
};

const NEXT: Record<Progress, Progress> = { chua: 'dang', dang: 'xong', xong: 'chua' };

/** Vòng tiến độ: rỗng là Chưa làm, nửa vòng là Đang làm, đầy kèm dấu tích là Đã xong. */
export const ProgressRing: React.FC<{ progress: Progress; size?: number }> = ({ progress, size = 22 }) => {
  const r = size / 2 - 1.5;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--m-line)" strokeWidth="2" />
      {progress === 'dang' && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--m-accent)"
          strokeWidth="2.5"
          strokeDasharray={`${c / 2} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
      {progress === 'xong' && <circle cx={size / 2} cy={size / 2} r={r + 0.5} fill="var(--m-ok)" />}
      {progress === 'xong' && (
        <path
          d={`M${size * 0.3} ${size * 0.52} l${size * 0.14} ${size * 0.14} l${size * 0.27} -${size * 0.3}`}
          fill="none"
          stroke="var(--m-card)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

interface MobileNoteRowProps {
  note: Note;
  onOpen: (note: Note) => void;
  onChangeProgress: (note: Note, progress: Progress) => void;
}

const SWIPE_DONE = 72;

export const MobileNoteRow: React.FC<MobileNoteRowProps> = ({ note, onOpen, onChangeProgress }) => {
  const progress = getProgress(note);
  const priority = getPriority(note);
  const subject = subjectOf(note.monHoc);
  const due = dueInfo(note.hanNop, progress === 'xong');
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number; locked: boolean | null } | null>(null);
  const moved = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, locked: null };
    moved.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (s.locked === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) s.locked = Math.abs(mx) > Math.abs(my) && mx > 0;
    if (!s.locked) return;
    moved.current = true;
    setDx(Math.max(0, Math.min(120, mx)));
  };
  const onPointerEnd = () => {
    if (start.current?.locked && dx >= SWIPE_DONE) onChangeProgress(note, progress === 'xong' ? 'chua' : 'xong');
    start.current = null;
    setDx(0);
  };

  const meta: React.ReactNode[] = [];
  if (due) meta.push(<span key="due" style={DUE_TONE_STYLE[due.tone]} className="font-medium">{due.text}</span>);
  else meta.push(<span key="day">{formatDateToDisplay(note.ngay)} {note.gio}</span>);
  if (note.tags?.length) meta.push(<span key="tag">#{note.tags[0]}</span>);
  const tasks = note.viecCanLam ?? [];
  if (tasks.length) meta.push(<span key="task">{tasks.filter((t) => t.done).length}/{tasks.length} việc</span>);

  return (
    <li className="m-row relative overflow-hidden" style={{ touchAction: 'pan-y' }}>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center pl-5 gap-2 text-white text-[13px] font-semibold"
        style={{ background: 'var(--m-swipe)', opacity: dx > 0 ? 1 : 0 }}
      >
        <Check className="w-4 h-4" />
        {progress === 'xong' ? 'Mở lại' : 'Xong'}
      </div>
      <div
        className={`relative flex items-center gap-3 px-4 py-3 ${dx === 0 ? 'm-swipe-back' : ''}`}
        style={{ transform: `translateX(${dx}px)`, background: 'var(--m-card)' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <button
          type="button"
          onClick={() => onChangeProgress(note, NEXT[progress])}
          aria-label={`Tiến độ: ${PROGRESS_LABEL[progress]}. Chạm để chuyển sang ${PROGRESS_LABEL[NEXT[progress]]}`}
          className="w-10 h-10 -ml-2 flex-none inline-flex items-center justify-center rounded-full cursor-pointer"
        >
          <ProgressRing progress={progress} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!moved.current) onOpen(note);
          }}
          className="flex-1 min-w-0 text-left cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span
              className={`text-[15px] font-semibold truncate ${progress === 'xong' ? 'line-through m-faint' : ''}`}
            >
              {note.tieuDe || 'Ghi chú không tiêu đề'}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[12.5px] m-muted">
            <span className="font-semibold" style={{ color: subject.accentColor }}>
              {subject.code}
            </span>
            {meta.map((m, i) => (
              <React.Fragment key={i}>
                <span aria-hidden="true" className="w-[3px] h-[3px] rounded-full" style={{ background: 'var(--m-faint)' }} />
                {m}
              </React.Fragment>
            ))}
          </span>
        </button>
        {priority !== 'thap' && progress !== 'xong' && (
          <Flag
            className="w-4 h-4 flex-none"
            style={{ color: priority === 'cao' ? 'var(--m-danger)' : 'var(--m-warn)' }}
            aria-label={priority === 'cao' ? 'Ưu tiên cao' : 'Ưu tiên trung bình'}
          />
        )}
      </div>
    </li>
  );
};
