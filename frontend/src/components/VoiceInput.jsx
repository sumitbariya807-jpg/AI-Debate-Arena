import React, { useEffect, useRef, useState } from 'react';

// Voice input via the browser's Web Speech API (Chrome, Edge, Safari).
// Speech is processed by the browser/OS vendor; nothing is sent to our server.
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const voiceSupported = Boolean(Recognition);

/** Mic button that appends recognised speech via onText(textToAppend). */
export function VoiceButton({ onText, disabled, lang = 'en-US' }) {
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  useEffect(() => () => recRef.current?.abort?.(), []);

  if (!voiceSupported) return null;

  function toggle() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      const said = Array.from(e.results)
        .slice(e.resultIndex)
        .filter((r) => r.isFinal)
        .map((r) => r[0].transcript.trim())
        .join(' ');
      if (said) onText(said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={listening}
      title={listening ? 'Stop dictation' : 'Dictate with your voice'}
      className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition focus-ring disabled:opacity-40 ${
        listening ? 'border-ember-600/50 bg-ember-600/20 text-ember-300' : 'border-white/15 bg-white/[0.04] text-white/75 hover:bg-white/[0.08]'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${listening ? 'bg-ember-500 animate-pulse-dot' : 'bg-white/40'}`} />
      {listening ? 'Listening… tap to stop' : '🎙 Speak'}
    </button>
  );
}

/** Reads text aloud with the browser's speech synthesis. */
export function SpeakButton({ text, className = '' }) {
  const [speaking, setSpeaking] = useState(false);
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return null;
  function toggle() {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  }
  return (
    <button type="button" onClick={toggle} className={`text-[11px] font-mono uppercase tracking-widest text-white/45 hover:text-white/80 ${className}`}>
      {speaking ? '■ stop' : '▶ listen'}
    </button>
  );
}
