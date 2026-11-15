import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchDebate } from '../api/debates';
import { GlassCard } from '../components/GlassCard.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';

const METRICS = [
  { key: 'logic', label: 'Logic' },
  { key: 'factAccuracy', label: 'Fact Accuracy' },
  { key: 'persuasiveness', label: 'Persuasiveness' },
  { key: 'communication', label: 'Communication' },
  { key: 'rebuttal', label: 'Rebuttal' },
];

function metricGradient(metric) {
  switch (metric) {
    case 'logic':
      return 'from-neon.cyan/45 to-neon.cyan/10';
    case 'factAccuracy':
      return 'from-neon.purple/45 to-neon.purple/10';
    case 'persuasiveness':
      return 'from-neon.pink/40 to-neon.pink/10';
    case 'communication':
      return 'from-white/40 to-white/10';
    default:
      return 'from-neon.cyan/25 to-neon.pink/10';
  }
}

const fmt = (v) => (typeof v === 'number' ? v.toFixed(1) : '—');
const pct = (v) => `${Math.max(0, Math.min(10, v || 0)) * 10}%`;

function JudgeBadge({ debate }) {
  const judge = debate.judge;
  if (!judge) {
    return (
      <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/70">
        Scored by the old in-browser estimator
      </span>
    );
  }
  if (judge.source === 'gemini') {
    return (
      <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-100">
        Judged by AI{judge.model ? ` · ${judge.model}` : ''}
      </span>
    );
  }
  return (
    <span
      className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-100"
      title={judge.fallbackReason ? `Reason: ${judge.fallbackReason}` : undefined}
    >
      Estimated by automatic text checks (AI judge unavailable)
    </span>
  );
}

export function JudgeResults() {
  const { id: debateId } = useParams();
  const [debate, setDebate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const d = await fetchDebate(debateId);
        if (mounted) setDebate(d);
      } catch (e) {
        if (mounted) setError(e?.message || 'Could not load results');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [debateId]);

  const score = debate?.score;
  const aiScore = debate?.aiScore;
  const judge = debate?.judge;
  const hasRebuttal = typeof score?.rebuttal === 'number';
  const metrics = hasRebuttal ? METRICS : METRICS.filter((m) => m.key !== 'rebuttal');

  const feedbackByRound = useMemo(
    () => Object.fromEntries((judge?.roundFeedback || []).map((f) => [f.roundNumber, f.comment])),
    [judge]
  );

  const winnerLabel = useMemo(() => {
    if (!debate?.winner) return null;
    if (debate.winner === 'user') {
      return { text: 'You Win', color: 'text-neon.cyan', glow: 'shadow-[0_0_22px_rgba(34,211,238,0.35)]' };
    }
    if (debate.winner === 'ai') {
      return { text: 'AI Wins', color: 'text-neon.pink', glow: 'shadow-[0_0_22px_rgba(244,114,182,0.30)]' };
    }
    return { text: 'Draw', color: 'text-neon.purple', glow: 'shadow-[0_0_22px_rgba(167,139,250,0.25)]' };
  }, [debate?.winner]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader
        kicker="Judge"
        title="Judge Results"
        subtitle="Logic, fact accuracy, persuasiveness, communication and rebuttal — for you and the AI — plus feedback."
      />

      {loading ? (
        <GlassCard className="p-8 text-white/60">Loading judge results…</GlassCard>
      ) : !debate ? (
        <GlassCard className="p-8 text-white/60">{error || 'Debate not found.'}</GlassCard>
      ) : debate.status !== 'completed' ? (
        <GlassCard className="p-8 text-white/70">
          This debate hasn’t been judged yet.{' '}
          <Link className="underline" to={`/debate/${debate._id}`}>
            Return to the debate
          </Link>{' '}
          and press End Debate when you’re done.
        </GlassCard>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-4">
            <GlassCard className="p-6 sm:p-8 relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.18),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(244,114,182,0.16),transparent_50%),radial-gradient(circle_at_60%_90%,rgba(167,139,250,0.14),transparent_55%)]" />
              <div className="relative">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-white/60 uppercase tracking-widest">Topic</div>
                    <div className="mt-2 text-2xl font-black">{debate.topicId?.title || '—'}</div>
                    <div className="mt-3 text-sm text-white/70">
                      Completed {debate.completedAt ? new Date(debate.completedAt).toLocaleString() : '—'}
                    </div>
                    <div className="mt-3">
                      <JudgeBadge debate={debate} />
                    </div>
                  </div>
                  {winnerLabel ? (
                    <div className="text-right">
                      <div className={`text-3xl font-black ${winnerLabel.color} ${winnerLabel.glow}`}>{winnerLabel.text}</div>
                      {aiScore ? (
                        <div className="mt-1 text-xs text-white/60">
                          You {fmt(score?.overall)} · AI {fmt(aiScore.overall)}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-6 space-y-4">
                  {metrics.map((m) => (
                    <div key={m.key} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="text-sm font-semibold">{m.label}</div>
                        <div className="text-xs text-white/60">/10</div>
                      </div>
                      <div className="mt-3 grid grid-cols-[3rem_1fr_2.5rem] items-center gap-3">
                        <div className="text-xs text-white/60">You</div>
                        <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                          <div className={`h-full bg-gradient-to-r ${metricGradient(m.key)}`} style={{ width: pct(score?.[m.key]) }} />
                        </div>
                        <div className="text-sm font-black text-right">{fmt(score?.[m.key])}</div>
                      </div>
                      {aiScore ? (
                        <div className="mt-2 grid grid-cols-[3rem_1fr_2.5rem] items-center gap-3">
                          <div className="text-xs text-white/60">AI</div>
                          <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                            <div className="h-full bg-white/30" style={{ width: pct(aiScore[m.key]) }} />
                          </div>
                          <div className="text-sm font-semibold text-right text-white/70">{fmt(aiScore[m.key])}</div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-5">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-xs text-white/60 uppercase tracking-widest">Your Overall Score</div>
                      <div className="mt-2 text-2xl font-black">{fmt(score?.overall)}</div>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white/70">
                      {judge ? `Average of ${metrics.length} criteria · 0–10` : '0–10'}
                    </div>
                  </div>
                </div>
              </div>
            </GlassCard>

            {judge ? (
              <GlassCard className="p-6 sm:p-8">
                <div className="text-sm font-bold">Judge’s Feedback</div>
                {judge.summary ? <p className="mt-3 text-sm text-white/80 leading-relaxed">{judge.summary}</p> : null}
                <div className="mt-5 grid sm:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-emerald-200/80 uppercase tracking-widest">What worked</div>
                    <ul className="mt-2 space-y-2 text-sm text-white/80 list-disc pl-5">
                      {(judge.strengths || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                      {!judge.strengths?.length ? <li className="text-white/50 list-none -ml-5">—</li> : null}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-amber-200/80 uppercase tracking-widest">To improve</div>
                    <ul className="mt-2 space-y-2 text-sm text-white/80 list-disc pl-5">
                      {(judge.improvements || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                      {!judge.improvements?.length ? <li className="text-white/50 list-none -ml-5">—</li> : null}
                    </ul>
                  </div>
                </div>
              </GlassCard>
            ) : null}
          </div>

          <div className="lg:col-span-5">
            <GlassCard className="p-6 sm:p-8">
              <div className="text-sm font-bold">Round History</div>
              <div className="mt-4 space-y-4">
                {(debate.rounds || []).slice().reverse().map((r) => (
                  <motion.div
                    key={r.roundNumber}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs text-white/60">Round {r.roundNumber}</div>
                      <div className="text-xs text-neon.cyan/80 font-semibold">{r.timedOut ? 'Timed out' : 'Argument + Rebuttal'}</div>
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-semibold text-white/60">Your argument</div>
                      <div className="mt-2 text-sm text-white/80 leading-relaxed whitespace-pre-wrap">
                        {r.timedOut ? <i className="text-white/50">No argument — time ran out</i> : r.userArgument}
                      </div>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs font-semibold text-white/60">
                        AI response{r.aiSource === 'mock' ? ' (offline practice reply)' : ''}
                      </div>
                      <div className="mt-2 text-sm text-white/80 leading-relaxed whitespace-pre-wrap">{r.aiResponse}</div>
                    </div>
                    {feedbackByRound[r.roundNumber] ? (
                      <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                        <div className="text-xs font-semibold text-white/60">Judge’s note</div>
                        <div className="mt-1 text-sm text-white/80">{feedbackByRound[r.roundNumber]}</div>
                      </div>
                    ) : null}
                  </motion.div>
                ))}
                {!debate.rounds?.length ? <div className="text-white/60 text-sm">No rounds available.</div> : null}
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
