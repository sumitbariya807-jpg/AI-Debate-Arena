import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchDebate } from '../api/debates';
import { GlassCard } from '../components/GlassCard.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';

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

export function JudgeResults() {
  const debateId = useMemo(() => window.location.pathname.split('/').pop(), []);
  const [debate, setDebate] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const d = await fetchDebate(debateId);
        if (mounted) setDebate(d);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [debateId]);

  const score = debate?.score;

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
        kicker="AI Judge"
        title="Judge Results"
        subtitle="Logic, fact accuracy, persuasiveness, communication, overall score, and winner."
      />

      {loading ? (
        <GlassCard className="p-8 text-white/60">Loading judge results…</GlassCard>
      ) : !debate ? (
        <GlassCard className="p-8 text-white/60">Debate not found.</GlassCard>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7">
            <GlassCard className="p-6 sm:p-8 relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.18),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(244,114,182,0.16),transparent_50%),radial-gradient(circle_at_60%_90%,rgba(167,139,250,0.14),transparent_55%)]" />
              <div className="relative">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-white/60 uppercase tracking-widest">Topic</div>
                    <div className="mt-2 text-2xl font-black">{debate.topicId?.title || '—'}</div>
                    <div className="mt-3 text-sm text-white/70">
                      Completed {debate.completedAt ? new Date(debate.completedAt).toLocaleString() : '—'}
                    </div>
                  </div>
                  {winnerLabel ? (
                    <div className="text-right">
                      <div className={`text-3xl font-black ${winnerLabel.color} ${winnerLabel.glow}`}>{winnerLabel.text}</div>
                      <div className="mt-1 text-xs text-white/60">Winner: {debate.winner}</div>
                    </div>
                  ) : null}
                </div>

                <div className="mt-6 grid sm:grid-cols-2 gap-4">
                  {[
                    { key: 'logic', label: 'Logic Score', value: score?.logic },
                    { key: 'factAccuracy', label: 'Fact Accuracy Score', value: score?.factAccuracy },
                    { key: 'persuasiveness', label: 'Persuasiveness Score', value: score?.persuasiveness },
                    { key: 'communication', label: 'Communication Score', value: score?.communication },
                  ].map((m) => (
                    <div key={m.key} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="text-xs text-white/60">{m.label}</div>
                      <div className="mt-2 flex items-baseline justify-between gap-3">
                        <div className="text-2xl font-black">{typeof m.value === 'number' ? m.value.toFixed(1) : '—'}</div>
                        <div className="text-xs text-white/60">/10</div>
                      </div>
                      <div className="mt-3 h-2 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-r ${metricGradient(m.key)}`}
                          style={{ width: `${Math.max(0, Math.min(10, m.value || 0)) * 10}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-5">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-xs text-white/60 uppercase tracking-widest">Overall Score</div>
                      <div className="mt-2 text-2xl font-black">{typeof score?.overall === 'number' ? score.overall.toFixed(1) : '—'}</div>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white/70">0–10</div>
                  </div>
                </div>
              </div>
            </GlassCard>
          </div>

          <div className="lg:col-span-5">
            <GlassCard className="p-6 sm:p-8">
              <div className="text-sm font-bold">Round History</div>
              <div className="mt-4 space-y-4">
                {(debate.rounds || []).slice().reverse().map((r) => (
                  <motion.div
                    key={`${r.roundNumber}-${r.userArgument?.slice(0, 8)}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs text-white/60">Round {r.roundNumber}</div>
                      <div className="text-xs text-neon.cyan/80 font-semibold">Argument + Rebuttal</div>
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-semibold text-white/60">Your argument</div>
                      <div className="mt-2 text-sm text-white/80 leading-relaxed whitespace-pre-wrap">{r.userArgument}</div>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs font-semibold text-white/60">AI response</div>
                      <div className="mt-2 text-sm text-white/80 leading-relaxed whitespace-pre-wrap">{r.aiResponse}</div>
                    </div>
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

