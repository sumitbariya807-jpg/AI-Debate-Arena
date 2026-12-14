import React, { useRef, useState } from 'react';
import { readResumeFile, RESUME_ACCEPT } from '../lib/resumeText.js';

/** Drag-and-drop (or click to browse) résumé reader. Calls onText(text) with the extracted text. */
export function ResumeDropzone({ onText, disabled = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState({ state: 'idle' }); // idle | reading | done | error

  async function handle(file) {
    if (!file || disabled) return;
    setStatus({ state: 'reading', name: file.name });
    try {
      const { text, truncated } = await readResumeFile(file);
      onText(text);
      setStatus({ state: 'done', name: file.name, chars: text.length, truncated });
    } catch (err) {
      setStatus({ state: 'error', name: file.name, message: err.message });
    }
  }

  const tone =
    status.state === 'error' ? 'border-red-400/60 bg-red-500/[0.06]'
      : dragging ? 'border-ember-400 bg-ember-400/10'
        : status.state === 'done' ? 'border-emerald-400/50 bg-emerald-400/[0.05]'
          : 'border-white/20 bg-white/[0.02] hover:border-ember-400/60 hover:bg-white/[0.04]';

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handle(e.dataTransfer.files?.[0]); }}
        aria-describedby="resume-drop-help"
        className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${tone}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8 text-ember-300" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        {status.state === 'reading' ? (
          <span className="text-sm text-white/80">Reading {status.name}…</span>
        ) : status.state === 'done' ? (
          <span className="text-sm text-white/85">
            <span className="text-emerald-300">✓</span> {status.name} — {status.chars.toLocaleString()} characters added below
            {status.truncated ? ' (trimmed to the first 6,000)' : ''}. Drop another file to replace it.
          </span>
        ) : (
          <>
            <span className="text-sm text-white/85"><span className="font-semibold text-ember-300">Drop your résumé here</span> or click to browse</span>
            <span id="resume-drop-help" className="text-xs text-white/45">PDF, Word (.docx) or .txt · up to 5 MB · read in your browser, not uploaded</span>
          </>
        )}
      </button>
      {status.state === 'error' ? <div role="alert" className="mt-2 text-sm text-red-300">{status.message}</div> : null}
      <input
        ref={inputRef}
        type="file"
        accept={RESUME_ACCEPT}
        className="hidden"
        onChange={(e) => { handle(e.target.files?.[0]); e.target.value = ''; }}
      />
    </div>
  );
}
