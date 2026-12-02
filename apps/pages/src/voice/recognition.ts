export interface SpeechResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
export interface SpeechResultEvent {
  readonly results: ArrayLike<SpeechResult>;
}
export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function speechConstructor(): SpeechRecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const host = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition;
}

export interface VoiceState {
  listening: boolean;
  transcript: string;
  error: string;
}

function recognitionError(code: string): string {
  if (code === "not-allowed" || code === "service-not-allowed") return "Microphone access was denied.";
  if (code === "audio-capture") return "No microphone was available.";
  if (code === "network") return "Speech recognition could not connect.";
  if (code === "no-speech") return "No speech was detected. Try again.";
  return "Speech recognition stopped. Try again.";
}

/** One explicit microphone session; results are dispatched once after the session ends. */
export class VoiceSession {
  private readonly recognition: SpeechRecognitionLike;
  private active = false;
  private stopping = false;
  private disposed = false;
  private failed = false;
  private finalText = "";
  private state: VoiceState = { listening: false, transcript: "", error: "" };

  constructor(
    create: SpeechRecognitionConstructor,
    private readonly onState: (state: VoiceState) => void,
    private readonly onFinal: (text: string) => void,
  ) {
    this.recognition = new create();
    this.recognition.continuous = false;
    this.recognition.interimResults = true;
    this.recognition.onstart = () => this.update({ listening: true });
    this.recognition.onresult = ({ results }) => {
      const all = Array.from(results);
      this.finalText = all.filter((result) => result.isFinal).map((result) => result[0].transcript).join(" ").trim().slice(0, 20000);
      const transcript = all.map((result) => result[0].transcript).join(" ").trim().slice(0, 20000);
      this.update({ transcript });
    };
    this.recognition.onerror = ({ error }) => {
      this.failed = true;
      this.update({ listening: false, error: recognitionError(error) });
    };
    this.recognition.onend = () => {
      if (!this.active || this.disposed) return;
      this.active = false;
      this.stopping = false;
      this.update({ listening: false });
      if (!this.failed && this.finalText) this.onFinal(this.finalText);
      else if (!this.failed) this.update({ error: "No speech was detected. Try again." });
    };
  }

  start(): void {
    if (this.active || this.disposed) return;
    this.active = true;
    this.stopping = false;
    this.failed = false;
    this.finalText = "";
    this.update({ listening: true, transcript: "", error: "" });
    try {
      this.recognition.start();
    } catch {
      this.active = false;
      this.update({ listening: false, error: "Unable to start speech recognition." });
    }
  }

  stop(): void {
    if (!this.active || this.stopping || this.disposed) return;
    this.stopping = true;
    try { this.recognition.stop(); }
    catch { this.active = false; this.update({ listening: false, error: "Unable to stop speech recognition." }); }
  }

  dispose(): void {
    this.disposed = true;
    this.active = false;
    this.recognition.onstart = null;
    this.recognition.onresult = null;
    this.recognition.onerror = null;
    this.recognition.onend = null;
    try { this.recognition.abort(); } catch { /* Browser already stopped. */ }
  }

  private update(change: Partial<VoiceState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...change };
    this.onState(this.state);
  }
}
