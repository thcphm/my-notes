/**
 * Nhận giọng nói trong ứng dụng Android. WebView của Android không có Web Speech API như Chrome,
 * nên dùng bộ nhận giọng nói của điện thoại qua plugin @capacitor-community/speech-recognition,
 * bọc lại cho giống đối tượng SpeechRecognition của trình duyệt để VoiceNote dùng chung một cách gọi.
 */

type Listener = { remove: () => Promise<void> };

export class NativeSpeechRecognition {
  lang = 'vi-VN';
  interimResults = true;
  continuous = true;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  private listeners: Listener[] = [];
  private lastText = '';
  private ended = false;

  private emit(text: string, isFinal: boolean) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ resultIndex: 0, results: [result] });
  }

  private async finish() {
    if (this.ended) return;
    this.ended = true;
    if (this.lastText) this.emit(this.lastText, true);
    for (const l of this.listeners) await l.remove().catch(() => {});
    this.listeners = [];
    this.onend?.();
  }

  async start() {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      const { available } = await SpeechRecognition.available();
      if (!available) {
        this.onerror?.({ error: 'not-supported' });
        return this.finish();
      }
      let perm = await SpeechRecognition.checkPermissions();
      if (perm.speechRecognition !== 'granted') perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== 'granted') {
        this.onerror?.({ error: 'not-allowed' });
        return this.finish();
      }
      this.listeners.push(
        await SpeechRecognition.addListener('partialResults', (data: { matches?: string[] }) => {
          const text = data.matches?.[0] ?? '';
          if (text) {
            this.lastText = text;
            this.emit(text, false);
          }
        }),
        await SpeechRecognition.addListener('listeningState', (data: { status: string }) => {
          if (data.status === 'stopped') void this.finish();
        }),
      );
      await SpeechRecognition.start({ language: this.lang, maxResults: 1, partialResults: true, popup: false });
    } catch {
      this.onerror?.({ error: 'no-speech' });
      void this.finish();
    }
  }

  async stop() {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      await SpeechRecognition.stop();
    } catch {
      // đã dừng
    }
    void this.finish();
  }

  abort() {
    void this.stop();
  }
}
