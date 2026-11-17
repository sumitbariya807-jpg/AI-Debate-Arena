import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { fetchTopics } from '../api/topics';
import { startExhibition, fetchExhibition, recentExhibitions } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Pill } from '../components/Bits.jsx';
import { SpeakButton } from '../components/VoiceInput.jsx';

const METRICS = [['logic', 'Logic'], ['factAccuracy', 'Facts'], ['persuasiveness', 'Persuasion'], ['communication', 'Clarity'], ['rebuttal', 'Rebuttal']];

/** Start an AI vs AI match. */
export function ExhibitionStart() {
  const navigate = useNavigate();
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [rounds, setRounds] = useState(2);
  const [recent, setRecent] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchTopics().then((t) => {
      setTopics(t || []);
      if (t?.[0]) setTopicId(t[0]._id);
    });
    recentExhibitions().then(setRecent).catch(() => {});
  }, []);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const ex = await startExhibition(topicId, rounds);
      navigate(`/practice/exhibition/${ex._id}`);
    } catch (e) {
      setError(e?.message || 'Could not start');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="AI vs AI" title={['Watch the machines', 'argue it out.']} subtitle="Two AI debaters take opposite sides; the judge scores both. A good way to see what strong arguments look like." />
      <div className="rounded-3xl border border-white/[0.08] p-6 space-y-5">
        <div>
          <label htmlFor="ex-topic" className="label-mono">Motion</label>
          <select id="ex-topic" value={topicId} onChange={(e) => setTopicId(e.target.value)} className="mt-2 w-full rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-3 text-sm focus-ring">
            {topics.map((t) => (
              <option key={t._id} value={t._id} className="bg-ink">
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="label-mono">Rounds</div>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3].map((n) => (
              <button key={n} onClick={() => setRounds(n)} aria-pressed={rounds === n} className={`h-10 w-12 rounded-full border text-sm focus-ring ${rounds === n ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75'}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <Button size="lg" onClick={go} disabled={busy || !topicId}>
          {busy ? 'Starting…' : 'Start the match →'}
        </Button>
        {error ? <div className="text-sm text-ember-300">{error}</div> : null}
      </div>
      {recent.length ? (
        <div className="mt-8">
          <div className="label-mono">Recent matches</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {recent.map((r) => (
              <Link key={r._id} to={`/practice/exhibition/${r._id}`} className="rounded-2xl bg-white/[0.03] px-4 py-3 text-sm hover:bg-white/[0.06]">
                <div className="truncate">{r.topicTitle}</div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-widest text-white/45">
                  {r.winner === 'draw' ? 'Draw' : `${r.winner} won`} · {r.scores?.for?.overall ?? '—'} vs {r.scores?.against?.overall ?? '—'}
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Watch an exhibition: polls until done. */
export function ExhibitionView() {
  const { id } = useParams();
  const [ex, setEx] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const e = await fetchExhibition(id);
        if (stop) return;
        setEx(e);
        if (e.status === 'generating' || e.status === 'judging') timer = setTimeout(tick, 1200);
      } catch (e) {
        if (!stop) setError(e?.message || 'Could not load the match');
      }
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (error) return <div className="mx-auto max-w-3xl px-4 py-12 text-white/70">{error}</div>;
  if (!ex) return <div className="mx-auto max-w-3xl px-4 py-12 flex items-center gap-3 text-white/60"><Spinner /> Loading match…</div>;

  const total = ex.maxRounds * 2;
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="min-w-0">
          <div className="label-mono">AI vs AI · exhibition</div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold leading-tight text-balance">{ex.topicTitle}</h1>
        </div>
        <Pill tone={ex.status === 'completed' ? 'sage' : 'amber'}>
          {ex.status === 'generating' ? `Arguing · ${ex.turns.length}/${total}` : ex.status === 'judging' ? 'Judging…' : ex.status === 'failed' ? 'Failed' : 'Finished'}
        </Pill>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-3">
          <AnimatePresence initial={false}>
            {ex.turns.map((t, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className={`max-w-[88%] rounded-3xl px-5 py-4 ${t.side === 'for' ? 'rounded-bl-md bg-ember-400/90 text-ink' : 'ml-auto rounded-br-md bg-white/[0.07]'}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className={`font-mono text-[11px] uppercase tracking-widest ${t.side === 'for' ? 'text-ink/60' : 'text-white/50'}`}>
                    Round {t.roundNumber} · {t.side}
                    {t.source === 'mock' ? ' · offline' : ''}
                  </span>
                  <SpeakButton text={t.text} className={t.side === 'for' ? '!text-ink/50' : ''} />
                </div>
                <p className="mt-2 text-sm leading-relaxed">{t.text}</p>
              </motion.div>
            ))}
          </AnimatePresence>
          {ex.status === 'generating' ? (
            <div className="flex items-center gap-3 text-sm text-white/55">
              <Spinner /> {ex.turns.length % 2 === 0 ? 'FOR' : 'AGAINST'} is preparing an argument…
            </div>
          ) : null}
        </div>

        <div className="lg:col-span-4">
          <div className="sticky top-24 rounded-3xl border border-white/[0.08] p-6">
            <div className="label-mono">Judge’s scorecard</div>
            {ex.status === 'completed' ? (
              <>
                <div className="mt-4 font-display text-2xl font-semibold">{ex.winner === 'draw' ? 'Draw' : `${ex.winner.toUpperCase()} wins`}</div>
                <div className="mt-1 text-xs text-white/50">{ex.judge?.source === 'gemini' ? 'Judged by AI' : 'Estimated by automatic text checks'}</div>
                <table className="mt-5 w-full text-sm">
                  <thead>
                    <tr className="font-mono text-[10px] uppercase tracking-widest text-white/45">
                      <th className="pb-2 text-left font-normal">Criterion</th>
                      <th className="pb-2 text-right font-normal">For</th>
                      <th className="pb-2 text-right font-normal">Against</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...METRICS, ['overall', 'Overall']].map(([k, l]) => (
                      <tr key={k} className="border-t border-white/[0.06]">
                        <td className="py-2 text-white/70">{l}</td>
                        <td className="py-2 text-right font-display">{ex.scores?.for?.[k] ?? '—'}</td>
                        <td className="py-2 text-right font-display">{ex.scores?.against?.[k] ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {ex.judge?.summary ? <p className="mt-4 text-sm text-white/65">{ex.judge.summary}</p> : null}
                <Link to="/practice/exhibition" className="mt-5 inline-block text-sm font-semibold text-ember-300">
                  Start another match →
                </Link>
              </>
            ) : (
              <p className="mt-4 text-sm text-white/55">Scores appear when the last round is done.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
