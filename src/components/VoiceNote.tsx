import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, X } from 'lucide-react';
import { PRIORITY_LABEL, Priority, SUBJECT_LIST, SubjectCode, subjectOf } from '../types/note';
import { DraftNote } from './ChatAssistant';
import { NativeSpeechRecognition } from '../platform/speech';

/**
 * Thành phần VoiceNote (Ghi chú bằng giọng nói): nút micro đặt cạnh ô tìm kiếm.
 * 1. Bấm micro, nói ý tưởng; trình duyệt chuyển lời nói thành chữ (Web Speech API, tiếng Việt).
 * 2. Người dùng xem và sửa lời đã nghe được.
 * 3. AI sửa lỗi chính tả và dấu câu, đặt tiêu đề, chọn môn, gắn tag, xếp độ ưu tiên.
 * 4. Người dùng xem bản AI soạn rồi mới bấm Lưu ghi chú.
 * Trình duyệt không hỗ trợ nhận giọng nói thì vẫn gõ được ở bước 2.
 */

interface VoiceNoteProps {
  onSave: (draft: DraftNote) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Recognition = any;

function getRecognitionClass(): (new () => Recognition) | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  // Ứng dụng Android: dùng bộ nhận giọng nói của điện thoại (src/platform/speech.ts)
  if (w.Capacitor?.isNativePlatform?.()) return NativeSpeechRecognition;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type Step = 'listen' | 'review' | 'processing' | 'result';

export const VoiceNote: React.FC<VoiceNoteProps> = ({ onSave }) => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('listen');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftNote | null>(null);
  const [fixes, setFixes] = useState<string[]>([]);
  const recognitionRef = useRef<Recognition | null>(null);
  const canListen = getRecognitionClass() !== null;

  useEffect(() => () => recognitionRef.current?.abort?.(), []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const startListening = () => {
    setError(null);
    const RecognitionClass = getRecognitionClass();
    if (!RecognitionClass) {
      setStep('review');
      return;
    }
    setError(null);
    const recognition = new RecognitionClass();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.continuous = true;
    let finalText = '';
    recognition.onresult = (event: Recognition) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += `${piece} `;
        else interim += piece;
      }
      setTranscript((finalText + interim).trim());
    };
    recognition.onerror = (event: Recognition) => {
      setError(event.error === 'not-allowed' ? 'Trình duyệt chưa được phép dùng micro. Bạn có thể gõ ở ô bên dưới.' : 'Chưa nghe được, thử nói lại.');
    };
    recognition.onend = () => {
      setListening(false);
      setStep('review');
      if (!finalText.trim()) {
        setError((prev) => prev ?? 'Chưa nghe được lời nào. Bấm Nói lại, nói gần micro hơn, hoặc gõ ý tưởng vào ô bên dưới.');
      }
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const stopListening = () => recognitionRef.current?.stop?.();

  const openDialog = () => {
    setOpen(true);
    setTranscript('');
    setDraft(null);
    setFixes([]);
    setError(null);
    setStep('listen');
    if (canListen) startListening();
    else setStep('review');
  };

  function close() {
    recognitionRef.current?.abort?.();
    setListening(false);
    setOpen(false);
  }

  const process = async () => {
    if (!transcript.trim()) return;
    setStep('processing');
    setError(null);
    try {
      const response = await fetch('/api/ai/voice-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript }),
      });
      const data = await response.json();
      if (!response.ok || !data?.note) {
        setError('Chưa gọi được AI, thử lại sau.');
        setStep('review');
        return;
      }
      setDraft(data.note as DraftNote);
      setFixes(Array.isArray(data.fixes) ? data.fixes : []);
      setStep('result');
    } catch {
      setError('Chưa gọi được AI, thử lại sau.');
      setStep('review');
    }
  };

  const save = () => {
    if (!draft) return;
    onSave(draft);
    close();
  };

  const field = 'w-full px-3 py-2 bg-white border border-slate-200 rounded-[10px] text-[14px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6FE0]';

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-label="Ghi chú bằng giọng nói"
        title="Ghi chú bằng giọng nói: nói ý tưởng, AI soạn thành ghi chú"
        className="h-[46px] w-[46px] shrink-0 inline-flex items-center justify-center rounded-[12px] border border-slate-200/90 bg-white hover:bg-slate-50 text-[#2B5BC7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
      >
        <Mic className="w-4.5 h-4.5" aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="voice-note-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[90vh] overflow-y-auto bg-white rounded-[14px] border border-slate-200 shadow-xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="voice-note-title" className="text-[18px] font-bold text-[#111827]">Ghi chú bằng giọng nói</h2>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  {step === 'result' ? 'Xem lại bản AI soạn rồi bấm Lưu ghi chú.' : 'Nói ý tưởng của bạn; AI sửa chính tả, gắn tag và xếp độ ưu tiên.'}
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[13px] font-medium text-slate-500 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Đóng</span>
              </button>
            </div>

            {step === 'listen' && (
              <div className="flex flex-col items-center gap-3 py-2">
                <button
                  type="button"
                  onClick={listening ? stopListening : startListening}
                  aria-label={listening ? 'Dừng ghi âm' : 'Bắt đầu nói'}
                  className={`w-[76px] h-[76px] rounded-full inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0] ${
                    listening ? 'bg-red-500 text-white' : 'bg-[#3B6FE0] text-white'
                  }`}
                >
                  {listening ? <MicOff className="w-8 h-8" aria-hidden="true" /> : <Mic className="w-8 h-8" aria-hidden="true" />}
                </button>
                <p className="text-[13.5px] font-semibold text-slate-700" aria-live="polite">
                  {listening ? 'Đang nghe... nói xong bấm nút đỏ để dừng' : 'Bấm để bắt đầu nói'}
                </p>
                {transcript && <p className="w-full text-[14px] text-slate-600 bg-[#F6F8FD] rounded-[10px] p-3 leading-relaxed">{transcript}</p>}
              </div>
            )}

            {(step === 'review' || step === 'processing') && (
              <div className="flex flex-col gap-2">
                <label htmlFor="voice-transcript" className="text-[13px] font-semibold text-slate-700">
                  {canListen ? 'Lời nghe được (sửa lại nếu nghe sai)' : 'Trình duyệt này không hỗ trợ nhận giọng nói, bạn gõ ý tưởng vào đây'}
                </label>
                <textarea
                  id="voice-transcript"
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  rows={5}
                  maxLength={3000}
                  className={field}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void process()}
                    disabled={step === 'processing' || !transcript.trim()}
                    className="h-[40px] px-4 rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:opacity-60 text-white text-[13.5px] font-semibold cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
                  >
                    {step === 'processing' ? 'AI đang soạn ghi chú...' : 'Nhờ AI soạn thành ghi chú'}
                  </button>
                  {canListen && (
                    <button
                      type="button"
                      onClick={() => {
                        setTranscript('');
                        setStep('listen');
                        startListening();
                      }}
                      disabled={step === 'processing'}
                      className="inline-flex items-center gap-1.5 h-[40px] px-3.5 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Nói lại</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {step === 'result' && draft && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-700">
                  Tiêu đề
                  <input value={draft.tieuDe} onChange={(e) => setDraft({ ...draft, tieuDe: e.target.value })} maxLength={120} className={field} />
                </label>
                <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-700">
                  Nội dung (đã sửa chính tả)
                  <textarea value={draft.noiDung} onChange={(e) => setDraft({ ...draft, noiDung: e.target.value })} rows={5} maxLength={3000} className={field} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-700">
                    Môn học
                    <select value={draft.monHoc} onChange={(e) => setDraft({ ...draft, monHoc: e.target.value as SubjectCode })} className={field}>
                      {SUBJECT_LIST.map((sub) => sub.code).map((code) => (
                        <option key={code} value={code}>
                          {code}: {subjectOf(code).name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[13px] font-semibold text-slate-700">
                    Độ ưu tiên
                    <select value={draft.uuTien} onChange={(e) => setDraft({ ...draft, uuTien: e.target.value as Priority })} className={field}>
                      {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-slate-700 mr-1">Tag</span>
                  {draft.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setDraft({ ...draft, tags: draft.tags.filter((t) => t !== tag) })}
                      aria-label={`Bỏ tag ${tag}`}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[12px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                    >
                      #{tag}
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {fixes.length > 0 && (
                  <div className="text-[12.5px] text-slate-600 bg-[#F6F8FD] rounded-[10px] p-3">
                    <span className="font-semibold text-[#2B5BC7]">AI đã sửa: </span>
                    {fixes.join('; ')}
                  </div>
                )}
                <details className="text-[12.5px] text-slate-500">
                  <summary className="cursor-pointer">Xem lời gốc</summary>
                  <p className="mt-1 leading-relaxed">{transcript}</p>
                </details>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={save}
                    disabled={!draft.noiDung.trim()}
                    className="h-[40px] px-5 rounded-[10px] bg-[#3B6FE0] hover:bg-[#2F5EC9] disabled:opacity-60 text-white text-[13.5px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#3B6FE0]"
                  >
                    Lưu ghi chú
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('review')}
                    className="h-[40px] px-4 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B6FE0]"
                  >
                    Sửa lời rồi soạn lại
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-[13px] font-medium text-red-600">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};
