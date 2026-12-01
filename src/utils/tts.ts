/**
 * Đọc to bằng giọng tiếng Việt của trình duyệt.
 * Chỉ đặt lang = 'vi-VN' thì khi máy không có giọng tiếng Việt, trình duyệt lấy giọng mặc định (thường là giọng
 * tiếng Anh) để đọc chữ Việt, nghe rất sai. Vì vậy ở đây luôn chọn hẳn một giọng tiếng Việt; không có thì không đọc.
 * Edge có sẵn giọng tự nhiên HoaiMy và NamMinh (cần mạng); Chrome chỉ có giọng tiếng Việt khi Windows đã cài.
 */

const VOICE_KEY = 'my_notes_voice_v1';
const RATE_KEY = 'my_notes_voice_rate_v1';

export type SpeakResult = 'ok' | 'no-voice' | 'unsupported';

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Các giọng tiếng Việt máy đang có, giọng tự nhiên (Online/Natural) đứng trước. */
export function vietnameseVoices(): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return [];
  const rank = (v: SpeechSynthesisVoice) => (/natural|online/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : 2);
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('vi'))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Tên ngắn để hiện trong ô chọn, ví dụ "HoaiMy (nữ, tự nhiên)". */
export function voiceLabel(v: SpeechSynthesisVoice): string {
  const name = v.name.replace(/^Microsoft\s+/i, '').replace(/\s*-\s*Vietnamese.*$/i, '').replace(/\s*\(Natural\)/i, '').replace(/\s+Online/i, '');
  const gender = /hoaimy/i.test(v.name) ? 'nữ' : /namminh/i.test(v.name) ? 'nam' : '';
  const natural = /natural|online/i.test(v.name) ? 'tự nhiên' : '';
  const extra = [gender, natural].filter(Boolean).join(', ');
  return extra ? `${name.trim()} (${extra})` : name.trim();
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Bỏ qua lỗi localStorage
  }
}

export function savedVoiceUri(): string | null {
  return read(VOICE_KEY);
}
export function saveVoiceUri(uri: string) {
  write(VOICE_KEY, uri);
}
export function savedRate(): number {
  const r = Number(read(RATE_KEY));
  return r >= 0.5 && r <= 2 ? r : 1;
}
export function saveRate(rate: number) {
  write(RATE_KEY, String(rate));
}

/** Giọng sẽ dùng: giọng đã chọn nếu còn, không thì giọng tiếng Việt đầu tiên. */
export function currentVoice(): SpeechSynthesisVoice | null {
  const list = vietnameseVoices();
  const uri = savedVoiceUri();
  return list.find((v) => v.voiceURI === uri) ?? list[0] ?? null;
}

export function speakVi(text: string): SpeakResult {
  if (!ttsSupported()) return 'unsupported';
  const voice = currentVoice();
  if (!voice) return 'no-voice';
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = savedRate();
  window.speechSynthesis.speak(u);
  return 'ok';
}

export const NO_VOICE_MESSAGE =
  'Máy chưa có giọng đọc tiếng Việt nên không đọc to được. Mở MY NOTES bằng Microsoft Edge để có giọng HoaiMy và NamMinh, hoặc cài giọng trong Windows: Cài đặt, Thời gian và ngôn ngữ, Giọng nói, Thêm giọng nói, Tiếng Việt.';
