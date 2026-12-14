import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProctorStatus, postProctorEvent } from '../api/proctor';
import { Button } from './Button.jsx';

const ACTIVITY = { interview: 'interview', debate: 'debate', room: 'live debate', exam: 'exam', aptitude: 'test', coding: 'coding round' };
const SNAPSHOT_EVERY_MS = 60_000;
const inFullscreen = () => Boolean(document.fullscreenElement);

function snapshotFrom(video) {
  try {
    if (!video || !video.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = Math.round((240 * video.videoHeight) / video.videoWidth) || 180;
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch {
    return undefined;
  }
}

/**
 * Proctoring for an interview, debate, exam, test or coding round.
 * Render it inside the page; it shows nothing until `active` is true.
 *  - before the session: rules + camera, microphone and full screen
 *  - during: live camera preview with mic level, warnings 1-3, block on the 4th
 * Violations are counted by the server (services/proctor.js), so a reload
 * does not reset them.
 */
export function Proctored({ kind, refId, active, onBlocked }) {
  const [phase, setPhase] = useState('idle'); // idle | gate | live | blocked
  const [gateError, setGateError] = useState(null);
  const [warning, setWarning] = useState(null); // { strikes, warningsLeft, label, fullscreen }
  const [blockInfo, setBlockInfo] = useState(null);
  const [level, setLevel] = useState(0);
  const [toast, setToast] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioRef = useRef(null);
  const liveSince = useRef(0);
  const lastReport = useRef(0);
  const blockedCb = useRef(onBlocked);
  blockedCb.current = onBlocked;
  const label = ACTIVITY[kind] || 'session';

  const block = useCallback((info) => {
    setBlockInfo(info);
    setPhase('blocked');
    blockedCb.current?.(info);
  }, []);

  // Already blocked? Show it as soon as a session would start.
  useEffect(() => {
    if (!active) return;
    fetchProctorStatus().then((s) => { if (s.blocked) block(s); }).catch(() => {});
  }, [active, block]);

  const stopMedia = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioRef.current) {
      cancelAnimationFrame(audioRef.current.raf);
      audioRef.current.ctx.close().catch(() => {});
      audioRef.current = null;
    }
  }, []);

  // Session started / ended
  useEffect(() => {
    if (active && refId) {
      setPhase((p) => (p === 'blocked' ? p : streamRef.current ? 'live' : 'gate'));
    } else {
      stopMedia();
      setWarning(null);
      setPhase((p) => (p === 'blocked' ? p : 'idle'));
      if (inFullscreen()) document.exitFullscreen?.().catch(() => {});
    }
  }, [active, refId, stopMedia]);

  useEffect(() => () => stopMedia(), [stopMedia]);

  const report = useCallback(async (type) => {
    if (phase !== 'live' && type !== 'snapshot') return;
    if (type !== 'snapshot') {
      if (Date.now() - liveSince.current < 1500) return; // permission prompts and the full-screen switch itself
      if (Date.now() - lastReport.current < 2500) return; // blur + visibilitychange for one switch
      lastReport.current = Date.now();
    }
    try {
      const r = await postProctorEvent({ kind, refId: String(refId), type, snapshot: snapshotFrom(videoRef.current) });
      if (r.blocked) return block(r);
      if (type !== 'snapshot' && !r.duplicate) setWarning({ strikes: r.strikes, warningsLeft: r.warningsLeft, max: r.maxWarnings, label: r.label, fullscreen: type === 'fullscreen_exit' });
    } catch {
      /* offline: the next event will still be counted */
    }
  }, [phase, kind, refId, block]);

  // Attach the stream to the preview and start the mic meter
  useEffect(() => {
    if (phase !== 'live' || !streamRef.current) return undefined;
    if (videoRef.current) videoRef.current.srcObject = streamRef.current;
    const tracks = streamRef.current.getTracks();
    const onEnded = (e) => report(e.target.kind === 'video' ? 'camera_off' : 'mic_off');
    tracks.forEach((t) => t.addEventListener('ended', onEnded));
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(streamRef.current).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!audioRef.current) return;
        analyser.getByteFrequencyData(data);
        setLevel(Math.min(1, data.reduce((a, b) => a + b, 0) / data.length / 60));
        audioRef.current.raf = requestAnimationFrame(tick);
      };
      audioRef.current = { ctx, raf: requestAnimationFrame(tick) };
    } catch { /* meter is optional */ }
    return () => tracks.forEach((t) => t.removeEventListener('ended', onEnded));
  }, [phase, report]);

  // Violation listeners, periodic snapshots, paste blocking
  useEffect(() => {
    if (phase !== 'live') return undefined;
    const onVisibility = () => document.visibilityState === 'hidden' && report('tab_hidden');
    const onBlur = () => document.visibilityState === 'visible' && report('window_blur');
    const onFs = () => !inFullscreen() && report('fullscreen_exit');
    const onPaste = (e) => {
      if (e.target.closest?.('textarea, input, [contenteditable], .cm-editor')) {
        e.preventDefault();
        setToast('Pasting is turned off during proctored sessions.');
        setTimeout(() => setToast(null), 2500);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('paste', onPaste, true);
    const snap = setInterval(() => report('snapshot'), SNAPSHOT_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('paste', onPaste, true);
      clearInterval(snap);
    };
  }, [phase, report]);

  async function start() {
    setGateError(null);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      return setGateError('Your browser blocked full screen. Allow it (or press F11) and try again.');
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: true });
    } catch (e) {
      if (inFullscreen()) document.exitFullscreen?.().catch(() => {});
      return setGateError(e?.name === 'NotAllowedError'
        ? 'Camera and microphone permission was denied. Allow both for this site in the browser’s address bar, then try again.'
        : 'No camera or microphone was found. Connect one and try again.');
    }
    liveSince.current = Date.now();
    setPhase('live');
    setTimeout(() => report('snapshot'), 3000);
  }

  if (phase === 'idle') return null;

  if (phase === 'blocked') {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/95 p-4" role="alertdialog" aria-modal="true" aria-labelledby="proctor-blocked">
        <div className="max-w-md rounded-3xl border border-red-500/40 bg-ink-700 p-6 text-center">
          <div className="label-mono !text-red-300">Account blocked</div>
          <h2 id="proctor-blocked" className="mt-3 font-display text-2xl font-semibold">You’ve been blocked from interviews, debates and tests</h2>
          <p className="mt-3 text-sm text-white/65">{blockInfo?.reason || 'Too many proctoring violations.'} An administrator can review your session and unblock your account.</p>
          <Link to="/dashboard" className="mt-5 inline-block rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold hover:bg-white/15">Go to dashboard</Link>
        </div>
      </div>
    );
  }

  if (phase === 'gate') {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/95 p-4" role="dialog" aria-modal="true" aria-labelledby="proctor-title">
        <div className="max-w-lg rounded-3xl border border-white/10 bg-ink-700 p-6">
          <div className="label-mono">Proctored {label}</div>
          <h2 id="proctor-title" className="mt-3 font-display text-2xl font-semibold">Camera, microphone and full screen stay on</h2>
          <ul className="mt-4 space-y-2 text-sm text-white/75">
            <li>📷 Your camera and microphone are monitored live. A small snapshot is saved every minute and whenever a rule is broken (admins only, deleted after 30 days).</li>
            <li>🖥️ The {label} runs in full screen. Pasting into answer boxes is turned off.</li>
            <li>⚠️ Switching tabs, switching to another app, leaving full screen or turning off the camera or microphone is a violation.</li>
            <li className="font-semibold text-ember-300">Violations 1, 2 and 3 get a warning. The 4th blocks your account from interviews, debates and tests until an administrator unblocks it.</li>
          </ul>
          {gateError ? <p className="mt-4 text-sm text-red-300" role="alert">{gateError}</p> : null}
          <Button className="mt-6 w-full" size="lg" onClick={start}>I agree — turn on camera & microphone</Button>
        </div>
      </div>
    );
  }

  // live
  return (
    <>
      <div className="fixed bottom-4 left-4 z-40 w-40 overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl" aria-label="Proctoring camera">
        <video ref={videoRef} autoPlay muted playsInline className="block h-[120px] w-full -scale-x-100 object-cover" />
        <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-white/80">
          <span className="inline-flex items-center gap-1 font-semibold text-red-400"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />LIVE</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" title="Microphone level">
            <span className="block h-full bg-emerald-400 transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
          </span>
          <span aria-hidden="true">🎙</span>
        </div>
      </div>
      {toast ? <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink-700 px-4 py-2 text-sm text-white shadow-xl" role="status">{toast}</div> : null}
      {warning ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/90 p-4" role="alertdialog" aria-modal="true" aria-labelledby="proctor-warning">
          <div className="max-w-md rounded-3xl border border-ember-600/50 bg-ink-700 p-6 text-center">
            <div className="label-mono !text-ember-300">Warning {warning.strikes} of {warning.max}</div>
            <h2 id="proctor-warning" className="mt-3 font-display text-2xl font-semibold">You {warning.label}</h2>
            <p className="mt-3 text-sm text-white/70">
              {warning.warningsLeft > 0
                ? `${warning.warningsLeft} warning${warning.warningsLeft === 1 ? '' : 's'} left. After that, the next violation blocks your account from interviews, debates and tests.`
                : 'This was your last warning. One more violation and your account will be blocked from interviews, debates and tests.'}
            </p>
            <Button
              className="mt-5"
              onClick={async () => {
                setWarning(null);
                if (!inFullscreen()) {
                  try { await document.documentElement.requestFullscreen(); } catch { /* user can press F11 */ }
                }
              }}
            >
              {warning.fullscreen || !inFullscreen() ? 'Return to full screen and continue' : 'I understand, continue'}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
