import React, { useState } from 'react';
import { factCheck } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { Pill, EmptyState } from '../components/Bits.jsx';
import { VoiceButton } from '../components/VoiceInput.jsx';

const VERDICT = {
  likely_true: ['Likely true', 'sage'],
  likely_false: ['Likely false', 'ember'],
  misleading: ['Misleading', 'ember'],
  unverifiable: ['Needs a source', 'amber'],
};

export function FactCheck() {
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await factCheck(text));
    } catch (e) {
      setError(e?.message || 'Could not check this text');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Fact-check" title={['Check your claims', 'before they check you.']} subtitle="Paste an argument. We pick out the factual claims and flag the ones that need a source." />
      <div className="rounded-3xl border border-white/[0.08] p-5">
        <TextArea className="h-40" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Remote work has risen 300% since 2019, and studies show productivity is up 13%…" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <VoiceButton onText={(t) => setText((a) => (a ? `${a} ${t}` : t))} />
          <Button onClick={run} disabled={busy || text.trim().length < 3}>
            {busy ? 'Checking…' : 'Check claims'}
          </Button>
        </div>
        {error ? <div className="mt-3 text-sm text-ember-300">{error}</div> : null}
      </div>

      {result ? (
        <div className="mt-6 space-y-3">
          <div className="text-sm text-white/55">
            {result.source === 'gemini'
              ? 'Checked by AI. Treat verdicts as a starting point and confirm with a primary source.'
              : 'AI fact-checking is unavailable right now, so these are the sentences that look like factual claims. Make sure you can cite each one.'}
          </div>
          {result.claims.length ? (
            result.claims.map((c, i) => {
              const [label, tone] = VERDICT[c.verdict] || VERDICT.unverifiable;
              return (
                <div key={i} className="rounded-3xl border border-white/[0.08] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-medium">“{c.claim}”</p>
                    <Pill tone={tone}>{label}</Pill>
                  </div>
                  <p className="mt-2 text-sm text-white/60">{c.explanation}</p>
                </div>
              );
            })
          ) : (
            <EmptyState title="No factual claims found">Arguments with figures, studies or dates show up here.</EmptyState>
          )}
        </div>
      ) : null}
    </div>
  );
}
