import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchDebate, completeDebate } from '../api/debates';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { createDebateSocket, debateSocketMessage } from '../lib/wsDebate';
import { judgeDebate } from '../lib/scoreJudge';

const ROUND_LIMIT = 3;
const TIMER_SECONDS = 120;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function formatSeconds(s) {
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${mm}:${String(ss).padStart(2, '0')}`;
}

export function DebateArena() {
  const { id } = useParams();
  const { user } = useAuth();

  const [debate, setDebate] = useState(null);
  const [loading, setLoading] = useState(true);

  const [arg, setArg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [aiStreaming, setAiStreaming] = useState(false);
  const [aiDraft, setAiDraft] = useState('');

  const [wsError, setWsError] = useState(null);

  const wsRef = useRef(null);
  const timerRef = useRef(null);
  const aiDraftRef = useRef('');
  const [timerLeft, setTimerLeft] = useState(TIMER_SECONDS);

  const roundNumber = useMemo(() => {
    const rounds = debate?.rounds || [];
    return rounds.length + 1;
  }, [debate]);

  const canSubmit = !loading && !submitting && !aiStreaming && roundNumber <= ROUND_LIMIT && !debate?.completedAt;

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const d = await fetchDebate(id);
        if (mounted) setDebate(d);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!debate || debate.completedAt) return;

    setTimerLeft(TIMER_SECONDS);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimerLeft((t) => {
        const next = t - 1;
        return next < 0 ? 0 : next;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [debate?.createdAt]);

  useEffect(() => {
    if (!debate || debate.completedAt) return;
    if (timerLeft > 0) return;
    // timer expired: end debate
    endDebate().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerLeft]);

  function cleanupWs() {
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
  }

  useEffect(() => {
    return () => {
      cleanupWs();
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startAiStream() {
    if (!debate) return;
    if (debate.completedAt) return;

    const argument = arg.trim();
    if (argument.length < 3) {
      setWsError('Argument must be at least 3 characters.');
      return;
    }

    setWsError(null);
    setSubmitting(true);
    setAiStreaming(true);
    setAiDraft('');
    aiDraftRef.current = '';

    const ws = createDebateSocket({ token: user?.token });
    wsRef.current = ws;

    ws.onopen = () => {
      const msg = debateSocketMessage({
        topicTitle: debate.topicId?.title,
        debateId: debate._id,
        roundNumber,
        argument,
      });
      console.log('[WS] sending ARGUMENT', msg);
      ws.send(JSON.stringify(msg));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('[WS] received', data);
        if (data.type === 'AI_CHUNK') {
          setAiDraft((d) => {
            const next = d + data.chunk;
            aiDraftRef.current = next;
            return next;
          });
        } else if (data.type === 'AI_END') {
          const committed = aiDraftRef.current;
          setDebate((prev) => {
            if (!prev) return prev;
            const nextRounds = [
              ...(prev.rounds || []),
              {
                roundNumber,
                userArgument: argument,
                aiResponse: committed,
              },
            ];
            return { ...prev, rounds: nextRounds };
          });

          setAiStreaming(false);
          setAiDraft('');
          aiDraftRef.current = '';
          setArg('');
          setSubmitting(false);
          cleanupWs();
        } else if (data.type === 'ERROR') {
          setWsError(data.error || 'WebSocket error');
          setAiStreaming(false);
          setSubmitting(false);
          cleanupWs();
        }
      } catch {
        // ignore
      }
    };

    ws.onerror = () => {
      console.error('[WS] connection error');
      setWsError('WebSocket connection error');
      setAiStreaming(false);
      setSubmitting(false);
      cleanupWs();
    };
  }

  async function endDebate() {
    if (!debate) return;
    if (debate.completedAt) return;
    if (aiStreaming) return;

    const rounds = debate.rounds || [];
    const judge = judgeDebate({ rounds });
    const updated = await completeDebate(debate._id, { judgePayload: judge });
    setDebate(updated);
    cleanupWs();
    window.location.href = `/judge/${debate._id}`;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {loading ? (
        <GlassCard className="p-10 text-white/60">Loading debate…</GlassCard>
      ) : !debate ? (
        <GlassCard className="p-10 text-white/60">Debate not found.</GlassCard>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4">
          {/* Split: left */}
          <div className="lg:col-span-7">
            <GlassCard className="p-4 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-white/60 uppercase tracking-widest">Debate Arena</div>
                  <div className="mt-2 text-xl sm:text-2xl font-black">{debate.topicId?.title || '—'}</div>
                  <div className="mt-2 text-sm text-white/70">
                    Round {Math.min(ROUND_LIMIT, roundNumber)} / {ROUND_LIMIT}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-white/60">Timer</div>
                  <div
                    className={`mt-1 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 ${timerLeft < 30 ? 'text-neon.pink' : 'text-white/90'}`}
                  >
                    <span className="font-black">{formatSeconds(clamp(timerLeft, 0, TIMER_SECONDS))}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 h-[420px] sm:h-[520px] overflow-y-auto pr-2">
                <div className="space-y-4">
                  {(debate.rounds || []).map((r) => (
                    <React.Fragment key={r.roundNumber}>
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-neon.cyan/10 border border-neon.cyan/25 px-4 py-3">
                          <div className="text-xs text-white/60">You • Round {r.roundNumber}</div>
                          <div className="mt-1 text-sm leading-relaxed text-white/90 whitespace-pre-wrap">{r.userArgument}</div>
                        </div>
                      </div>
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                          <div className="text-xs text-white/60">AI • Round {r.roundNumber}</div>
                          <div className="mt-1 text-sm leading-relaxed text-white/85 whitespace-pre-wrap">{r.aiResponse}</div>
                        </div>
                      </div>
                    </React.Fragment>
                  ))}

                  {aiStreaming ? (
                    <div className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                        <div className="text-xs text-white/60">AI • Round {roundNumber}</div>
                        <div className="mt-1 text-sm leading-relaxed text-white/85 flex items-center gap-2">
                          <Spinner />
                          <span>{aiDraft || 'Thinking…'}</span>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {!debate.rounds?.length && !aiStreaming ? (
                    <div className="text-white/60 text-sm">Write your first argument to begin.</div>
                  ) : null}
                </div>
              </div>

              <div className="mt-5">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <div className="text-xs text-white/60 mb-1">Your argument (Round {roundNumber})</div>
                    <TextArea
                      className="h-28 sm:h-24"
                      value={arg}
                      onChange={(e) => setArg(e.target.value)}
                      placeholder="Structure your claim, include evidence signals, address counterpoints, and ask a question…"
                      disabled={debate.completedAt}
                    />
                  </div>

                  <div className="sm:w-40 flex flex-col gap-3">
                    <Button disabled={!canSubmit || arg.trim().length < 3} onClick={startAiStream} className="w-full">
                      {submitting ? 'Submitting…' : aiStreaming ? 'Streaming…' : 'Submit'}
                    </Button>
                    <Button variant="ghost" onClick={endDebate} disabled={aiStreaming || Boolean(debate.completedAt)}>
                      End Debate
                    </Button>
                  </div>
                </div>

                {wsError ? <div className="mt-3 text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{wsError}</div> : null}

                <div className="mt-3 text-xs text-white/60">Tip: Add numbers, causal connectors, and a question to improve judge scoring.</div>
              </div>
            </GlassCard>
          </div>

          {/* Split: right */}
          <div className="lg:col-span-5 space-y-4">
            <GlassCard className="p-5">
              <div className="text-sm font-bold">Debate History</div>
              <div className="mt-3 space-y-3">
                {(debate.rounds || []).map((r) => (
                  <div key={`h-${r.roundNumber}`} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs text-white/60">Round {r.roundNumber}</div>
                      <div className="text-xs text-neon.cyan/80 font-semibold">AI + You</div>
                    </div>
                    <div className="mt-2 text-sm text-white/80 line-clamp-3">{r.userArgument}</div>
                    <div className="mt-3 text-xs text-white/60">AI response:</div>
                    <div className="mt-1 text-sm text-white/75 line-clamp-3">{r.aiResponse}</div>
                  </div>
                ))}
                {!debate.rounds?.length ? <div className="text-sm text-white/60">No rounds yet.</div> : null}
              </div>
            </GlassCard>

            <GlassCard className="p-5">
              <div className="text-sm font-bold">AI Judge Preview</div>
              <div className="mt-3 text-sm text-white/70 leading-relaxed">
                When you end the debate, the AI Judge computes 0–10 scores for logic, fact accuracy, persuasiveness, and communication.
              </div>
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs text-white/60">Rounds included</div>
                <div className="mt-2 text-2xl font-black">{debate.rounds?.length || 0} / {ROUND_LIMIT}</div>
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}

