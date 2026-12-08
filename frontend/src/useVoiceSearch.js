import { useCallback, useEffect, useRef, useState } from "react";
import { getRecognition, voiceErrorKey, voiceLang } from "./voice";

// Tap-to-speak search. onInterim(text) while talking, onFinal(text) once the sentence is done.
export default function useVoiceSearch({ lang = "en", onInterim, onFinal }) {
  const Engine = getRecognition();
  const [listening, setListening] = useState(false);
  const [errorKey, setErrorKey] = useState("");
  const rec = useRef(null), handlers = useRef({});
  handlers.current = { onInterim, onFinal };

  const stop = useCallback(() => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  const start = useCallback(() => {
    if (!Engine) return;
    try { rec.current?.abort(); } catch { /* nothing running */ }
    setErrorKey("");
    const r = new Engine();
    r.lang = voiceLang(lang).bcp;
    r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let finalText = "", sent = false;
    r.onstart = () => setListening(true);
    r.onresult = e => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const piece = e.results[i][0]?.transcript || "";
        if (e.results[i].isFinal) finalText += piece; else interim += piece;
      }
      if (interim) handlers.current.onInterim?.(finalText + interim);
    };
    r.onerror = e => { setErrorKey(voiceErrorKey(e.error)); };
    r.onend = () => {
      setListening(false);
      if (!sent && finalText.trim()) { sent = true; handlers.current.onFinal?.(finalText.trim()); }
      if (rec.current === r) rec.current = null;
    };
    rec.current = r;
    try { r.start(); } catch { setErrorKey("vcFailed"); setListening(false); }
  }, [Engine, lang]);

  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  return { supported: !!Engine, listening, errorKey, clearError: () => setErrorKey(""), start, stop };
}
