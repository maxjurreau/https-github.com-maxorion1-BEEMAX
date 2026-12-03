import { useEffect, useRef, useState } from "react";
import { speechConstructor, VoiceSession, type VoiceState } from "./recognition";

export function useVoiceRecognition(onFinal: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<VoiceState>({ listening: false, transcript: "", error: "" });
  const session = useRef<VoiceSession | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    const Constructor = speechConstructor();
    if (!Constructor) return;
    setSupported(true);
    try {
      const instance = new VoiceSession(Constructor, setState, (text) => onFinalRef.current(text));
      session.current = instance;
      return () => { session.current = null; instance.dispose(); };
    } catch {
      setSupported(false);
    }
  }, []);

  return { ...state, supported, start: () => session.current?.start(), stop: () => session.current?.stop() };
}
