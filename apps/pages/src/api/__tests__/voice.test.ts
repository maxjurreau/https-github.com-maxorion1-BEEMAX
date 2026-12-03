import { afterEach, describe, expect, it, vi } from "vitest";
import { spokenNavigation } from "../../voice/commands";
import { speechConstructor, VoiceSession, type SpeechRecognitionLike, type SpeechResultEvent } from "../../voice/recognition";

class FakeRecognition implements SpeechRecognitionLike {
  static latest: FakeRecognition;
  continuous = true;
  interimResults = false;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onresult: ((event: SpeechResultEvent) => void) | null = null;
  start = vi.fn(() => this.onstart?.());
  stop = vi.fn();
  abort = vi.fn();
  constructor() { FakeRecognition.latest = this; }
  result(text: string, isFinal: boolean) {
    this.onresult?.({ results: [{ isFinal, 0: { transcript: text } }] });
  }
}
afterEach(() => vi.unstubAllGlobals());

describe("voice commands", () => {
  it("executes only exact safe navigation phrases", () => {
    expect(spokenNavigation("Open MAX-SPORTS.")).toBe("max-sports");
    expect(spokenNavigation("show topology")).toBe("topology");
    expect(spokenNavigation("show runtime")).toBe("runtime");
    expect(spokenNavigation("don't open max sports")).toBeUndefined();
    expect(spokenNavigation("shutdown runtime")).toBeUndefined();
    expect(spokenNavigation("constructor")).toBeUndefined();
  });
  it("defers interim transcripts and emits the final result once on end", () => {
    const state = vi.fn(), final = vi.fn();
    const voice = new VoiceSession(FakeRecognition, state, final);
    const recognition = FakeRecognition.latest;
    voice.start();
    voice.start();
    expect(recognition.start).toHaveBeenCalledOnce();
    expect(recognition.continuous).toBe(false);
    recognition.result("open max", false);
    expect(final).not.toHaveBeenCalled();
    recognition.result("open max sports", true);
    expect(final).not.toHaveBeenCalled();
    recognition.onend?.();
    recognition.onend?.();
    expect(final).toHaveBeenCalledExactlyOnceWith("open max sports");
    expect(state).toHaveBeenLastCalledWith({ listening: false, transcript: "open max sports", error: "" });
    voice.dispose();
  });
  it("reports permission failures and stops late callbacks after disposal", () => {
    const state = vi.fn(), final = vi.fn();
    const voice = new VoiceSession(FakeRecognition, state, final);
    const recognition = FakeRecognition.latest;
    voice.start();
    recognition.result("open max sports", true);
    recognition.onerror?.({ error: "not-allowed" });
    recognition.onend?.();
    expect(final).not.toHaveBeenCalled();
    expect(state).toHaveBeenLastCalledWith(expect.objectContaining({ listening: false, error: "Microphone access was denied." }));
    voice.start();
    voice.stop();
    voice.stop();
    expect(recognition.stop).toHaveBeenCalledOnce();
    const lateEnd = recognition.onend;
    voice.dispose();
    lateEnd?.();
    expect(recognition.abort).toHaveBeenCalledOnce();
    expect(final).not.toHaveBeenCalled();
  });
  it("handles unsupported browsers and start errors", () => {
    vi.stubGlobal("window", {});
    expect(speechConstructor()).toBeUndefined();
    const state = vi.fn();
    const voice = new VoiceSession(FakeRecognition, state, vi.fn());
    FakeRecognition.latest.start.mockImplementation(() => { throw new Error("busy"); });
    voice.start();
    expect(state).toHaveBeenLastCalledWith(expect.objectContaining({ listening: false, error: "Unable to start speech recognition." }));
    voice.dispose();
  });
});
