import React, { useEffect, useRef, useState } from 'react';
import { recordExamEvent } from '../api/practice';
import { Button } from './Button.jsx';

const inFullscreen = () => Boolean(document.fullscreenElement);

/**
 * Exam integrity while an attempt is running:
 *  - reports tab switches / window blur and leaving full screen to the server
 *  - warns the student how many switches are left (server decides when to end)
 *  - for exams that require it, blocks the paper until full screen is on
 *  - discourages copying question text
 */
export function useExamProctor(attempt, onEndedEarly) {
  const running = attempt?.status === 'in_progress';
  const requireFs = Boolean(attempt?.config?.requireFullscreen);
  const max = attempt?.config?.maxTabSwitches || 0;
  const [warning, setWarning] = useState(null);
  const [fs, setFs] = useState(inFullscreen());
  const last = useRef(0);
  const endedRef = useRef(onEndedEarly);
  endedRef.current = onEndedEarly;

  useEffect(() => {
    if (!running) return undefined;
    const report = async (type) => {
      // One event per second at most (blur + visibilitychange fire together)
      if (Date.now() - last.current < 1000) return;
      last.current = Date.now();
      try {
        const r = await recordExamEvent(attempt.id, type);
        if (r.endedEarly) {
          endedRef.current?.(r.attempt);
          return;
        }
        const what = type === 'tab_hidden' ? 'You left the exam tab' : 'You left full screen';
        setWarning(r.max ? `${what}. ${r.remaining > 0 ? `${r.remaining} more and the exam will be submitted automatically.` : 'One more and the exam will be submitted automatically.'}` : `${what}. This is recorded on your result.`);
      } catch {
        /* offline: nothing to do */
      }
    };
    const onVisibility = () => document.visibilityState === 'hidden' && report('tab_hidden');
    const onBlur = () => report('tab_hidden');
    const onFs = () => {
      setFs(inFullscreen());
      if (requireFs && !inFullscreen()) report('fullscreen_exit');
    };
    const noCopy = (e) => {
      if (e.target.closest?.('[data-exam-question]')) e.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('copy', noCopy);
    document.addEventListener('contextmenu', noCopy);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('copy', noCopy);
      document.removeEventListener('contextmenu', noCopy);
    };
  }, [running, attempt?.id, requireFs]);

  // Leave full screen when the exam ends
  useEffect(() => {
    if (!running && inFullscreen()) document.exitFullscreen?.().catch(() => {});
  }, [running]);

  return { warning, dismiss: () => setWarning(null), needsFullscreen: running && requireFs && !fs, max };
}

export function FullscreenGate({ onEnter, max }) {
  const [err, setErr] = useState(null);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/95 p-4" role="dialog" aria-modal="true" aria-labelledby="fs-title">
      <div className="max-w-md rounded-3xl border border-white/10 bg-ink-700 p-6 text-center">
        <div className="label-mono">Proctored exam</div>
        <h2 id="fs-title" className="mt-3 font-display text-2xl font-semibold">This exam runs in full screen</h2>
        <p className="mt-3 text-sm text-white/65">
          Switching tabs or leaving full screen is recorded{max ? ` — after ${max} times the exam is submitted automatically` : ''}. Your timer keeps running.
        </p>
        {err ? <p className="mt-3 text-sm text-ember-300">{err}</p> : null}
        <Button
          className="mt-5"
          onClick={async () => {
            try {
              await document.documentElement.requestFullscreen();
              onEnter?.();
            } catch {
              setErr('Your browser blocked full screen. Allow it, or press F11.');
            }
          }}
        >
          Enter full screen
        </Button>
      </div>
    </div>
  );
}

export function ProctorWarning({ text, onClose }) {
  if (!text) return null;
  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-ember-600/40 bg-ember-600/[0.1] px-4 py-3 text-sm text-ember-300" role="alert">
      <span className="flex-1">⚠ {text}</span>
      <button className="text-white/50 hover:text-white" aria-label="Dismiss warning" onClick={onClose}>✕</button>
    </div>
  );
}
