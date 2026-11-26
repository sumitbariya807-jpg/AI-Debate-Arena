import React, { useState } from 'react';
import { apiFetch } from '../api/client';
import { Button } from './Button.jsx';

const TEMPLATE = [
  'category,topic,difficulty,text,option_a,option_b,option_c,option_d,answer,explanation,passage',
  'quantitative,percentages,easy,What is 25% of 200?,25,50,75,100,B,25% of 200 = 50.,',
  'verbal,synonyms,easy,"Choose the synonym of ""rapid"".",Slow,Quick,Late,Calm,B,Rapid means quick.,',
].join('\n');

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'questions-template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Admin: bulk-import questions from a CSV file, with a preview first. */
export function ImportQuestions({ onDone, onClose }) {
  const [csv, setCsv] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function onFile(e) {
    const f = e.target.files?.[0];
    setPreview(null);
    setError(null);
    if (!f) return;
    if (f.size > 2_000_000) return setError('File is larger than 2 MB.');
    setName(f.name);
    setCsv(await f.text());
  }
  async function send(dryRun) {
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch('/api/admin/assessments/questions/import', { method: 'POST', body: { csv, dryRun } });
      if (dryRun) setPreview(r);
      else {
        onDone?.(`Imported ${r.created} question${r.created === 1 ? '' : 's'}${r.skipped ? `, skipped ${r.skipped} already in the bank` : ''}${r.errors.length ? `, ${r.errors.length} rows had errors` : ''}.`);
        onClose?.();
      }
    } catch (e) {
      setError(e?.message || 'Import failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.04] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold">Import questions from CSV</div>
        <button type="button" className="text-sm text-ember-300 underline underline-offset-4" onClick={downloadTemplate}>Download template</button>
      </div>
      <p className="text-sm text-white/60">
        Columns: <code className="font-mono text-xs">category, topic, difficulty, text, option_a … option_f, answer, explanation, passage</code>. Answer is a letter (A–F) or number (1–6). Up to 500 rows; questions already in the bank are skipped.
      </p>
      <label className="block">
        <span className="sr-only">CSV file</span>
        <input type="file" accept=".csv,text/csv" onChange={onFile} className="block w-full text-sm text-white/70 file:mr-3 file:rounded-full file:border-0 file:bg-stone-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-ink" />
      </label>
      {error ? <div className="text-sm text-ember-300" role="alert">{error}</div> : null}
      {preview ? (
        <div className="rounded-2xl bg-white/[0.04] p-4 text-sm" aria-live="polite">
          <div>
            <span className="font-semibold">{name}</span>: {preview.rows} rows · <span className="text-sage-300">{preview.valid} ready to import</span>
            {preview.skipped ? ` · ${preview.skipped} already exist` : ''}
            {preview.errors.length ? <span className="text-ember-300"> · {preview.errors.length} with errors</span> : ''}
          </div>
          {preview.errors.length ? (
            <ul className="mt-2 max-h-40 space-y-1 overflow-auto font-mono text-xs text-ember-300">
              {preview.errors.map((e) => <li key={e.line}>Line {e.line}: {e.error}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" disabled={!csv || busy} onClick={() => send(true)}>{busy && !preview ? 'Checking…' : 'Check file'}</Button>
        <Button type="button" disabled={!preview || !preview.valid || busy} onClick={() => send(false)}>{busy && preview ? 'Importing…' : `Import ${preview?.valid ?? ''} questions`}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </div>
  );
}
