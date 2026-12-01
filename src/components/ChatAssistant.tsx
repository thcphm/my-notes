import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, MessageCircle, Mic, MicOff, Minimize2, Plus, Send, Volume2, X } from 'lucide-react';
import { NO_VOICE_MESSAGE, currentVoice, saveRate, saveVoiceUri, savedRate, speakVi, ttsSupported, vietnameseVoices, voiceLabel } from '../utils/tts';
import { openMindMap } from './MindMap';
import {
  Note,
  PRIORITY_LABEL,
  PRIORITY_LIST,
  PROGRESS_LABEL,
  Priority,
  Progress,
  SubjectCode,
  getPriority,
  getProgress,
  subjectOf,
} from '../types/note';
import { formatDue, parseDue } from '../utils/deadline';
import { formatDateToDisplay } from '../utils/storage';

/**
 * Thành phần ChatAssistant: Trợ lý AI có ngữ cảnh, mở thành ngăn chat trượt từ bên phải.
 * - Hỏi đáp xuyên suốt trên kho ghi chú (RAG): mỗi câu trả lời kèm các ghi chú nguồn, bấm để mở.
 * - Nơi khác trong ứng dụng mở ngăn này bằng sự kiện 'copilot:ask' (nút Hỏi AI, thanh AI 1 chạm).
 * - Biết người dùng đang ở màn hình nào và đang xem ghi chú nào, gửi kèm ngữ cảnh đó cho AI.
 * - Gợi ý nhanh thay đổi theo màn hình (danh sách, chi tiết ghi chú, lịch, phòng học, thống kê...).
 * - Bôi đen một đoạn chữ bất kỳ trong ứng dụng thì hiện nút "Hỏi trợ lý" để hỏi về đúng đoạn đó.
 * - AI có thể đề xuất hành động (mở ghi chú, đổi tiến độ, độ ưu tiên, hạn nộp, thêm tag, chuyển màn hình);
 *   ứng dụng chỉ làm khi người dùng bấm nút xác nhận trên từng đề xuất.
 * - Soạn sẵn ghi chú 5 trường để người dùng bấm lưu; gõ hoặc nói (Web Speech API, tiếng Việt).
 * - Phím tắt Ctrl + / để mở hoặc đóng, Esc để đóng.
 */

export interface DraftNote {
  tieuDe: string;
  noiDung: string;
  monHoc: SubjectCode;
  tags: string[];
  uuTien: Priority;
}

export type CopilotScreen = 'list' | 'form' | 'categories' | 'dashboard' | 'planner' | 'study' | 'sync';

export interface CopilotContext {
  screen: CopilotScreen;
  screenLabel: string;
  focusNote: Note | null;
  focusLabel: string;
}

export type CopilotAction =
  | { type: 'mo_ghi_chu'; id: string }
  | { type: 'doi_tien_do'; id: string; value: Progress }
  | { type: 'doi_uu_tien'; id: string; value: Priority }
  | { type: 'dat_han_nop'; id: string; value: string }
  | { type: 'them_tag'; id: string; tags: string[] }
  | { type: 'mo_man_hinh'; value: CopilotScreen }
  | { type: 've_so_do'; value: string };

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  note?: DraftNote | null;
  saved?: boolean;
  viaVoice?: boolean;
  nguon?: 'ghi-chu' | 'ngoai';
  quote?: string;
  actions?: CopilotAction[];
  done?: number[];
  sources?: string[];
}

interface ChatAssistantProps {
  notes: Note[];
  context: CopilotContext;
  onCreateNote: (draft: DraftNote) => void;
  onOpenNote: (note: Note) => void;
  onUpdateNote: (id: string, patch: Partial<Note>) => void;
  onGoScreen: (screen: CopilotScreen) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Recognition = any;

function getRecognitionClass(): (new () => Recognition) | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Ô chọn giọng đọc tiếng Việt và tốc độ đọc, đặt ở chân ngăn trợ lý. */
const VoiceSettings: React.FC<{ onNoVoice: () => void }> = ({ onNoVoice }) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => vietnameseVoices());
  const [uri, setUri] = useState<string>(() => currentVoice()?.voiceURI ?? '');
  const [rate, setRate] = useState<number>(savedRate);
  useEffect(() => {
    if (!ttsSupported()) return undefined;
    // Danh sách giọng của trình duyệt có thể tải chậm: cập nhật khi trình duyệt báo
    const update = () => {
      const list = vietnameseVoices();
      setVoices(list);
      setUri((prev) => (list.some((v) => v.voiceURI === prev) ? prev : list[0]?.voiceURI ?? ''));
    };
    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  if (!ttsSupported()) return null;
  const chosen = voices.find((v) => v.voiceURI === uri);
  return (
    <details className="text-[12px] text-slate-600">
      <summary className="cursor-pointer select-none inline-flex items-center gap-1.5 hover:text-[#111827]">
        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Giọng đọc: {chosen ? voiceLabel(chosen) : 'máy chưa có giọng tiếng Việt'}</span>
      </summary>
      {voices.length === 0 ? (
        <p className="mt-1.5 leading-relaxed">{NO_VOICE_MESSAGE}</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="tts-voice">Chọn giọng đọc</label>
          <select
            id="tts-voice"
            value={uri}
            onChange={(e) => {
              setUri(e.target.value);
              saveVoiceUri(e.target.value);
            }}
            className="h-[30px] px-2 rounded-[8px] border border-slate-200 bg-white text-[12px] text-slate-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {voiceLabel(v)}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="tts-rate">Tốc độ đọc</label>
          <select
            id="tts-rate"
            value={rate}
            onChange={(e) => {
              const r = Number(e.target.value);
              setRate(r);
              saveRate(r);
            }}
            className="h-[30px] px-2 rounded-[8px] border border-slate-200 bg-white text-[12px] text-slate-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            <option value={0.85}>Đọc chậm</option>
            <option value={1}>Tốc độ thường</option>
            <option value={1.2}>Đọc nhanh</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (speakVi('Xin chào, mình là trợ lý ghi chú của bạn.') === 'no-voice') onNoVoice();
            }}
            className="h-[30px] px-2.5 rounded-[8px] border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            Nghe thử
          </button>
        </div>
      )}
    </details>
  );
};

const SCREEN_NAME: Record<CopilotScreen, string> = {
  list: 'Danh sách ghi chú',
  form: 'Thêm/Sửa ghi chú',
  categories: 'Quản lý danh mục',
  dashboard: 'Thống kê',
  planner: 'Lịch và kế hoạch',
  study: 'Phòng học',
  sync: 'Đồng bộ',
};

const WELCOME: ChatMessage = {
  role: 'assistant',
  text: 'Chào bạn, mình là Trợ lý Quản lý Ghi chú Cá nhân. Mình biết bạn đang ở màn hình nào và đang xem ghi chú nào. Bạn có thể hỏi, nhờ soạn ghi chú, hoặc nhờ đổi tiến độ, hạn nộp; mình chỉ làm khi bạn bấm xác nhận.',
};

/** Gợi ý nhanh theo ngữ cảnh hiện tại. */
function quickPrompts(context: CopilotContext, quote: string | null): string[] {
  if (quote) return ['Giải thích đoạn này dễ hiểu hơn', 'Đoạn này liên quan ghi chú nào khác?', 'Lưu đoạn này thành ghi chú'];
  if (context.focusNote) {
    return ['Tóm tắt ghi chú này trong 3 câu', 'Giải thích ghi chú này dễ hiểu hơn', 'Bước tiếp theo mình nên làm gì?', 'Chuyển ghi chú này sang Đang làm'];
  }
  switch (context.screen) {
    case 'planner':
      return ['Tuần này mình có những gì?', 'Ngày nào mình đang trống?', 'Ghi chú nào sắp đến hạn?'];
    case 'study':
      return ['Mình nên học ghi chú nào trước?', 'Ghi chú nào ưu tiên cao mà chưa xong?'];
    case 'dashboard':
      return ['Nhận xét tiến độ của mình', 'Môn nào mình ghi chép ít nhất?'];
    case 'categories':
      return ['Tag nào mình dùng nhiều nhất?', 'Có bao nhiêu ghi chú chưa có tag?'];
    default:
      return ['Hôm nay mình nên làm gì trước?', 'Ghi chú nào sắp đến hạn?', 'Mở Phòng học'];
  }
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({ notes, context, onCreateNote, onOpenNote, onUpdateNote, onGoScreen }) => {
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [allowGeneral, setAllowGeneral] = useState(true);
  const [useContext, setUseContext] = useState(true);
  const [quote, setQuote] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ text: string; x: number; y: number } | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const canListen = getRecognitionClass() !== null;
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(
    () => () => {
      recognitionRef.current?.abort?.();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    },
    []
  );

  // Phím tắt Ctrl + / (hoặc Cmd + /) để mở hoặc đóng trợ lý
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Bôi đen chữ ở bất kỳ đâu (trừ ô nhập và khung trợ lý): hiện nút "Hỏi trợ lý" ngay dưới đoạn chọn
  useEffect(() => {
    const onUp = () => {
      window.setTimeout(() => {
        const sel = window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (!sel || sel.rangeCount === 0 || text.length < 3) {
          setSelection(null);
          return;
        }
        const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
        if (!node || panelRef.current?.contains(node) || node.closest('input, textarea, select, [data-copilot-ignore]')) {
          setSelection(null);
          return;
        }
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        setSelection({
          text: text.slice(0, 800),
          x: Math.min(window.innerWidth - 170, Math.max(8, rect.left + rect.width / 2 - 80)),
          y: Math.min(window.innerHeight - 48, rect.bottom + 8),
        });
      }, 0);
    };
    const onScroll = () => setSelection(null);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('keyup', onUp);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('keyup', onUp);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  const focus = useContext ? context.focusNote : null;
  const sendRef = useRef<(text: string) => void>(() => undefined);

  const send = async (raw: string, viaVoice = false) => {
    const text = raw.trim();
    if (!text || loading) return;
    const sentQuote = quote;
    const history = [...messages, { role: 'user' as const, text, viaVoice, quote: sentQuote ?? undefined }];
    setMessages(history);
    setInput('');
    setQuote(null);
    setLoading(true);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history.slice(-8).map((m) => ({ role: m.role, text: m.quote ? `${m.text}\n(Đoạn đã chọn: "${m.quote}")` : m.text })),
          allowGeneral,
          context: useContext
            ? {
                manHinh: SCREEN_NAME[context.screen],
                ghiChuDangXem: focus ? { id: focus.id, cachXem: context.focusLabel } : null,
                doanChon: sentQuote,
              }
            : { manHinh: null, ghiChuDangXem: null, doanChon: sentQuote },
          notes: notes
            .filter((n) => !n.luuTru)
            .map((n) => ({
              id: n.id,
              tieuDe: n.tieuDe,
              noiDung: n.noiDung,
              monHoc: n.monHoc,
              thoiGian: `${formatDateToDisplay(n.ngay)} ${n.gio}`,
              tags: n.tags ?? [],
              tienDo: PROGRESS_LABEL[getProgress(n)],
              uuTien: PRIORITY_LABEL[getPriority(n)],
              hanNop: n.hanNop ?? null,
              viecChuaXong: (n.viecCanLam ?? []).filter((t) => !t.done).length,
            })),
        }),
      });
      const data = await response.json();
      if (!response.ok || typeof data?.reply !== 'string') {
        setMessages((prev) => [...prev, { role: 'assistant', text: 'Chưa gọi được AI, thử lại sau.' }]);
        return;
      }
      const actions = (Array.isArray(data.actions) ? data.actions : []).filter(
        (a: CopilotAction) => a.type === 'mo_man_hinh' || a.type === 've_so_do' || byId.has((a as { id: string }).id)
      ) as CopilotAction[];
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply,
          note: data.note ?? null,
          nguon: data.nguon === 'ngoai' ? 'ngoai' : 'ghi-chu',
          actions,
          done: [],
          sources: (Array.isArray(data.ids) ? data.ids : []).filter((id: string) => byId.has(id)),
        },
      ]);
      // Hỏi bằng giọng nói thì trợ lý cũng đọc to câu trả lời
      if (viaVoice && speakVi(data.reply) === 'no-voice') setVoiceError(NO_VOICE_MESSAGE);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', text: 'Chưa gọi được AI, thử lại sau.' }]);
    } finally {
      setLoading(false);
    }
  };

  sendRef.current = (text: string) => void send(text);

  // Mở ngăn chat từ nơi khác: nút Hỏi AI cạnh ô tìm kiếm, nút Hỏi trợ lý trong chi tiết ghi chú
  useEffect(() => {
    const onAsk = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; quote?: string }>).detail ?? {};
      setOpen(true);
      if (detail.quote) setQuote(detail.quote);
      if (detail.text && detail.text.trim()) window.setTimeout(() => sendRef.current(detail.text!), 30);
      else window.setTimeout(() => inputRef.current?.focus(), 60);
    };
    window.addEventListener('copilot:ask', onAsk);
    return () => window.removeEventListener('copilot:ask', onAsk);
  }, []);

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop?.();
      return;
    }
    const RecognitionClass = getRecognitionClass();
    if (!RecognitionClass) return;
    setVoiceError(null);
    const recognition = new RecognitionClass();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.continuous = false;
    let finalText = '';
    recognition.onresult = (event: Recognition) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += piece;
        else interim += piece;
      }
      setInput((finalText + interim).trim());
    };
    recognition.onerror = (event: Recognition) => {
      setVoiceError(event.error === 'not-allowed' ? 'Trình duyệt chưa được phép dùng micro.' : 'Chưa nghe được, thử nói lại.');
    };
    recognition.onend = () => {
      setListening(false);
      if (finalText.trim()) void send(finalText, true);
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const saveDraft = (index: number, draft: DraftNote) => {
    onCreateNote(draft);
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, saved: true } : m)));
  };

  /** Mô tả một đề xuất hành động bằng lời, để người dùng đọc trước khi bấm. */
  const describe = (a: CopilotAction): string => {
    if (a.type === 'mo_man_hinh') return `Mở màn hình ${SCREEN_NAME[a.value]}`;
    if (a.type === 've_so_do') return `Vẽ sơ đồ tư duy: ${mindMapScope(a.value).topic}`;
    const title = byId.get(a.id)?.tieuDe || 'Ghi chú không tiêu đề';
    switch (a.type) {
      case 'mo_ghi_chu':
        return `Mở ghi chú "${title}"`;
      case 'doi_tien_do':
        return `Đổi tiến độ "${title}" thành ${PROGRESS_LABEL[a.value]}`;
      case 'doi_uu_tien':
        return `Đổi độ ưu tiên "${title}" thành ${PRIORITY_LABEL[a.value]}`;
      case 'dat_han_nop': {
        const due = parseDue(a.value);
        return `Đặt hạn nộp "${title}" lúc ${due ? formatDue(due) : a.value}`;
      }
      case 'them_tag':
        return `Thêm tag ${a.tags.map((t) => `#${t}`).join(', ')} cho "${title}"`;
      default:
        return '';
    }
  };

  /** Phạm vi sơ đồ tư duy từ đề xuất của AI: cả kho, một môn/nhóm, hoặc một ghi chú. */
  function mindMapScope(value: string): { topic: string; ids: string[] } {
    const active = notes.filter((n) => !n.luuTru);
    if (value === 'tat-ca') return { topic: 'Toàn bộ ghi chú', ids: active.map((n) => n.id) };
    const one = byId.get(value);
    if (one) return { topic: one.tieuDe || 'Ghi chú này', ids: [one.id] };
    return { topic: subjectOf(value).name, ids: active.filter((n) => n.monHoc === value).map((n) => n.id) };
  }

  const runAction = (messageIndex: number, actionIndex: number, a: CopilotAction) => {
    if (a.type === 'mo_man_hinh') {
      onGoScreen(a.value);
    } else if (a.type === 've_so_do') {
      openMindMap(mindMapScope(a.value));
    } else {
      const target = byId.get(a.id);
      if (!target) return;
      if (a.type === 'mo_ghi_chu') onOpenNote(target);
      if (a.type === 'doi_tien_do') onUpdateNote(target.id, { tienDo: a.value });
      if (a.type === 'doi_uu_tien') onUpdateNote(target.id, { uuTien: a.value, quanTrong: a.value === 'cao' ? true : target.quanTrong });
      if (a.type === 'dat_han_nop') onUpdateNote(target.id, { hanNop: a.value });
      if (a.type === 'them_tag') onUpdateNote(target.id, { tags: Array.from(new Set([...(target.tags ?? []), ...a.tags])).slice(0, 5) });
    }
    setMessages((prev) => prev.map((m, i) => (i === messageIndex ? { ...m, done: [...(m.done ?? []), actionIndex] } : m)));
  };

  const askAboutSelection = () => {
    if (!selection) return;
    setQuote(selection.text);
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    setOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 50);
  };

  const selectionButton = selection && (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={askAboutSelection}
      style={{ left: selection.x, top: selection.y }}
      className="fixed z-[70] h-[34px] px-3 rounded-[10px] bg-[#15243B] hover:bg-[#1F3352] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 shadow-[0_6px_18px_rgba(15,23,42,0.28)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
    >
      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Hỏi trợ lý về đoạn này</span>
    </button>
  );

  if (!open) {
    return (
      <>
        {selectionButton}
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Mở trợ lý AI (Ctrl + /)"
          className="copilot-launcher fixed bottom-6 right-6 max-[899px]:right-3 max-[899px]:bottom-[calc(76px+env(safe-area-inset-bottom))] max-[899px]:h-[48px] max-[899px]:w-[48px] max-[899px]:px-0 max-[899px]:justify-center z-[60] h-[52px] px-5 rounded-full bg-[#15243B] hover:bg-[#1F3352] text-white text-[14px] font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(15,23,42,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] cursor-pointer"
        >
          <MessageCircle className="w-5 h-5" aria-hidden="true" />
          <span className="max-[899px]:sr-only">Trợ lý AI</span>
        </button>
      </>
    );
  }

  const contextLine = focus
    ? `${context.focusLabel}: ${focus.tieuDe || 'Ghi chú không tiêu đề'}`
    : `Màn hình ${SCREEN_NAME[context.screen]}`;

  return (
    <>
      {selectionButton}
      <section
        ref={panelRef}
        aria-label="Trợ lý AI"
        data-copilot-ignore
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        className={`copilot-drawer fixed top-0 right-0 bottom-0 z-[60] max-w-[100vw] bg-white border-l border-slate-200 shadow-[-12px_0_40px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden ${
          wide ? 'w-[640px]' : 'w-[420px]'
        }`}
      >
        <header className="px-4 py-3 bg-[#15243B] text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold leading-tight">Trợ lý AI</h2>
            <p className="text-[12px] text-[#B5C7E5] leading-tight">
              Trả lời từ {notes.filter((n) => !n.luuTru).length} ghi chú, Ctrl + / để mở nhanh
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWide(!wide)}
              aria-label={wide ? 'Thu hẹp ngăn trợ lý' : 'Mở rộng ngăn trợ lý'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {wide ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng trợ lý AI"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Ngữ cảnh đang gửi kèm câu hỏi */}
        <div className="px-4 py-2 border-b border-slate-200 bg-[#F6F8FD] flex items-center justify-between gap-2">
          <p className="min-w-0 text-[12.5px] text-slate-700 truncate" title={contextLine}>
            <span className="font-semibold text-[#2B5BC7]">Ngữ cảnh: </span>
            {useContext ? contextLine : 'không gửi kèm'}
          </p>
          <button
            type="button"
            onClick={() => setUseContext(!useContext)}
            aria-pressed={useContext}
            className="shrink-0 text-[12px] font-semibold text-[#2B5BC7] hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
          >
            {useContext ? 'Bỏ ngữ cảnh' : 'Dùng ngữ cảnh'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 bg-[#F5F6FA]" aria-live="polite">
          {messages.map((message, index) => (
            <div key={index} className={`flex flex-col gap-2 ${message.role === 'user' ? 'items-end' : 'items-start'}`}>
              {message.quote && (
                <p className="max-w-[88%] px-3 py-1.5 rounded-[10px] border-l-[3px] border-[#3B6FE0] bg-white text-[12.5px] text-slate-600 italic line-clamp-3">
                  {message.quote}
                </p>
              )}
              <div
                className={`max-w-[88%] px-3.5 py-2.5 rounded-[14px] text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                  message.role === 'user'
                    ? 'bg-[#3B6FE0] text-white rounded-br-[4px]'
                    : 'bg-white border border-slate-200 text-slate-700 rounded-bl-[4px]'
                }`}
              >
                {message.viaVoice && <span className="block text-[11px] font-semibold opacity-80 mb-0.5">Qua giọng nói</span>}
                {message.role === 'assistant' && message.nguon && (message.nguon === 'ngoai' || (message.sources?.length ?? 0) > 0) && (
                  <span
                    className={`inline-block mb-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                      message.nguon === 'ngoai' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {message.nguon === 'ngoai' ? 'Kiến thức chung của AI, nên kiểm tra lại' : 'Từ ghi chú của bạn'}
                  </span>
                )}
                {message.role === 'assistant' && message.nguon && (message.nguon === 'ngoai' || (message.sources?.length ?? 0) > 0) && <br />}
                {message.text}
              </div>
              {message.role === 'assistant' && index > 0 && ttsSupported() && (
                <button
                  type="button"
                  onClick={() => {
                    if (speakVi(message.text) === 'no-voice') setVoiceError(NO_VOICE_MESSAGE);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-500 hover:text-[#2B5BC7] rounded px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đọc to</span>
                </button>
              )}

              {message.sources && message.sources.length > 0 && (
                <div className="w-[88%] flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-semibold text-slate-500">Nguồn:</span>
                  {message.sources.map((id) => {
                    const src = byId.get(id);
                    if (!src) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onOpenNote(src)}
                        title="Mở ghi chú này"
                        className="max-w-full truncate px-2 py-0.5 rounded-full text-[11.5px] font-semibold cursor-pointer hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                        style={{ backgroundColor: subjectOf(src.monHoc).badgeBg, color: subjectOf(src.monHoc).badgeText }}
                      >
                        {src.monHoc}: {src.tieuDe || 'Ghi chú không tiêu đề'}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Đề xuất hành động: chỉ làm khi người dùng bấm */}
              {message.actions && message.actions.length > 0 && (
                <div className="w-[88%] flex flex-col gap-1.5">
                  <span className="text-[11.5px] font-semibold text-slate-500">Trợ lý đề xuất, bấm để làm:</span>
                  {message.actions.map((a, ai) => {
                    const done = message.done?.includes(ai);
                    return (
                      <div key={ai} className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-[10px] px-3 py-2">
                        <span className="text-[12.5px] text-slate-700 leading-snug min-w-0">{describe(a)}</span>
                        <button
                          type="button"
                          disabled={done}
                          onClick={() => runAction(index, ai, a)}
                          className="shrink-0 h-[30px] px-3 rounded-[8px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[12px] font-semibold cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#3B6FE0]"
                        >
                          {done ? 'Đã làm' : a.type === 'mo_ghi_chu' || a.type === 'mo_man_hinh' || a.type === 've_so_do' ? 'Mở' : 'Làm'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {message.note && (
                <div className="w-[88%] bg-white border border-[#DCE5F8] rounded-[12px] p-3 flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#2B5BC7]">Ghi chú AI soạn sẵn</span>
                  <p className="text-[14px] font-bold text-[#111827] leading-snug">{message.note.tieuDe}</p>
                  <p className="text-[13px] text-slate-600 leading-relaxed">{message.note.noiDung}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{ backgroundColor: subjectOf(message.note.monHoc).badgeBg, color: subjectOf(message.note.monHoc).badgeText }}
                    >
                      {message.note.monHoc}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                      Ưu tiên: {PRIORITY_LABEL[message.note.uuTien]}
                    </span>
                    {message.note.tags.map((tag) => (
                      <span key={tag} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={message.saved}
                    onClick={() => message.note && saveDraft(index, message.note)}
                    className="mt-1 self-start inline-flex items-center gap-1.5 px-3 h-[34px] rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[12.5px] font-semibold cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{message.saved ? 'Đã lưu vào ghi chú' : 'Lưu thành ghi chú'}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="self-start px-3.5 py-2.5 rounded-[14px] bg-white border border-slate-200 text-[13px] text-slate-500">Đang trả lời...</div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="p-3 border-t border-slate-200 bg-white flex flex-col gap-2"
        >
          {/* Gợi ý nhanh theo ngữ cảnh */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Gợi ý câu hỏi theo ngữ cảnh">
            {quickPrompts(useContext ? context : { ...context, focusNote: null, screen: 'list' }, quote).map((p) => (
              <button
                key={p}
                type="button"
                disabled={loading}
                onClick={() => void send(p)}
                className="h-[28px] px-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-600 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                {p}
              </button>
            ))}
          </div>
          {quote && (
            <div className="flex items-start gap-2 px-2.5 py-1.5 rounded-[10px] bg-[#F6F8FD] border border-[#DCE5F8]">
              <p className="flex-1 min-w-0 text-[12px] text-slate-600 line-clamp-2">
                <span className="font-semibold text-[#2B5BC7] not-italic">Đoạn đã chọn: </span>
                <span className="italic">{quote}</span>
              </p>
              <button
                type="button"
                onClick={() => setQuote(null)}
                aria-label="Bỏ đoạn đã chọn"
                className="shrink-0 w-6 h-6 inline-flex items-center justify-center rounded text-slate-500 hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={2}
              placeholder={listening ? 'Đang nghe, bạn nói đi...' : quote ? 'Hỏi về đoạn đã chọn...' : 'Gõ câu hỏi hoặc việc cần làm...'}
              aria-label="Tin nhắn gửi trợ lý AI"
              className="flex-1 resize-none px-3 py-2 bg-white border border-slate-200 rounded-[12px] text-[13.5px] text-[#111827] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3B6FE0] focus:border-[#3B6FE0]"
            />
            {canListen && (
              <button
                type="button"
                onClick={toggleListening}
                aria-pressed={listening}
                aria-label={listening ? 'Dừng nghe' : 'Nói với trợ lý AI'}
                className={`w-[42px] h-[42px] shrink-0 inline-flex items-center justify-center rounded-[12px] border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0] ${
                  listening ? 'bg-red-50 border-red-200 text-red-600' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" aria-hidden="true" /> : <Mic className="w-4 h-4" aria-hidden="true" />}
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Gửi"
              className="w-[42px] h-[42px] shrink-0 inline-flex items-center justify-center rounded-[12px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:opacity-50 text-white cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowGeneral}
              onChange={(e) => setAllowGeneral(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-[#3B6FE0] focus:ring-[#3B6FE0] cursor-pointer"
            />
            <span>Cho AI trả lời cả ngoài ghi chú (có ghi nhãn nguồn)</span>
          </label>
          <VoiceSettings onNoVoice={() => setVoiceError(NO_VOICE_MESSAGE)} />
          {voiceError && (
            <p role="alert" className="text-[12px] font-medium text-red-600">
              {voiceError}
            </p>
          )}
          {!canListen && <p className="text-[12px] text-slate-500">Trình duyệt này không hỗ trợ nhập bằng giọng nói; hãy dùng Chrome hoặc Edge.</p>}
        </form>
      </section>
    </>
  );
};

export function isDraftNote(value: unknown): value is DraftNote {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.tieuDe === 'string' &&
    typeof v.noiDung === 'string' &&
    typeof v.monHoc === 'string' &&
    (v.monHoc as string).trim() !== '' &&
    Array.isArray(v.tags) &&
    PRIORITY_LIST.includes(v.uuTien as Priority)
  );
}
