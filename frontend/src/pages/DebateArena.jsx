import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fetchDebate, completeDebate } from '../api/debates';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { createDebateSocket, argumentMessage, timeoutMessage } from '../lib/wsDebate';
import { BigTimer } from '../components/RollingNumber.jsx';
import { CoachPanel } from '../components/Coach.jsx';
import { VoiceButton, SpeakButton } from '../components/VoiceInput.jsx';
import { Proctored } from '../components/Proctored.jsx';

const MAX_ARGUMENT_CHARS = 2000; // matches backend/src/services/ai/opponent.js

function formatSeconds(s) {
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${mm}:${String(ss).padStart(2, '0')}`;
}

function positionLabel(p) {
  return p === 'against' ? 'Against' : 'For';
}

export function DebateArena() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [debate, setDebate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [arg, setArg] = useState('');
  const [aiStreaming, setAiStreaming] = useState(false);
  const [pendingArgument, setPendingArgument] = useState(null);
  const [aiDraft, setAiDraft] = useState('');
  const [wsError, setWsError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [ending, setEnding] = useState(false);

  const wsRef = useRef(null);
  // Server time minus local time, so the countdown follows the server's clock.
  const clockOffsetRef = useRef(0);
  const timeoutSentForRoundRef = useRef(null);
  const [now, setNow] = useState(Date.now());

  const state = debate?.state;
  const isActive = debate && debate.status === 'active';
  const maxRounds = state?.maxRounds ?? debate?.maxRounds ?? 3;
  const roundsPlayed = debate?.rounds?.length || 0;
  const roundsRemaining = state?.roundsRemaining ?? Math.max(0, maxRounds - roundsPlayed);
  const roundNumber = Math.min(roundsPlayed + 1, maxRounds);

  const deadlineMs = state?.roundDeadline ? new Date(state.roundDeadline).getTime() : null;
  const timerLeft = deadlineMs ? Math.max(0, Math.ceil((deadlineMs - (now + clockOffsetRef.current)) / 1000)) : null;

  const canSubmit = isActive && roundsRemaining > 0 && !aiStreaming && !ending;

  function applyServerState(nextState) {
    if (nextState?.serverTime) clockOffsetRef.current = new Date(nextState.serverTime).getTime() - Date.now();
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const d = await fetchDebate(id);
        if (!mounted) return;
        applyServerState(d?.state);
        setDebate(d);
      } catch (e) {
        if (mounted) setLoadError(e?.message || 'Could not load debate');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  // 1s tick for the countdown display
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  function cleanupWs() {
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
  }

  useEffect(() => () => cleanupWs(), []);

  // Timer ran out: ask the server to record a timed-out round (it re-checks the deadline).
  useEffect(() => {
    if (timerLeft !== 0 || !canSubmit) return;
    if (timeoutSentForRoundRef.current === roundsPlayed + 1) return;
    timeoutSentForRoundRef.current = roundsPlayed + 1;
    sendTurn(timeoutMessage({ debateId: debate._id }), null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerLeft, canSubmit, roundsPlayed]);

  function sendTurn(message, argumentText) {
    setWsError(null);
    setNotice(null);
    setAiStreaming(true);
    setPendingArgument(argumentText);
    setAiDraft('');

    const ws = createDebateSocket();
    wsRef.current = ws;
    let finished = false;

    const fail = (text) => {
      finished = true;
      setWsError(text);
      setAiStreaming(false);
      setPendingArgument(null);
      setAiDraft('');
      cleanupWs();
    };

    ws.onopen = () => ws.send(JSON.stringify(message));

    ws.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (data.type === 'AI_CHUNK') {
        setAiDraft((d) => d + data.chunk);
      } else if (data.type === 'AI_END') {
        finished = true;
        applyServerState(data.state);
        setDebate((prev) => (prev ? { ...prev, rounds: [...(prev.rounds || []), data.round], state: data.state } : prev));
        if (data.round?.timedOut) {
          setNotice(data.lateArgumentDiscarded
            ? 'Your argument arrived after the round timer ran out, so this round was recorded as timed out.'
            : 'Time ran out for this round, so the AI took its turn.');
        } else if (data.aiFallback === 'not_configured') {
          setNotice('No AI key is configured on the server, so replies come from the offline practice opponent.');
        } else if (data.aiFallback) {
          setNotice('The AI service was unavailable, so this reply came from the offline practice opponent.');
        }
        if (argumentText !== null) setArg('');
        setAiStreaming(false);
        setPendingArgument(null);
        setAiDraft('');
        cleanupWs();
      } else if (data.type === 'ERROR') {
        fail(data.error || 'Something went wrong');
      }
    };

    ws.onerror = () => {
      if (!finished) fail('Could not connect to the debate server. Check that you are logged in and try again.');
    };
    ws.onclose = () => {
      if (!finished) fail('Connection closed before the AI replied. Reload to see the latest state.');
    };
  }

  function submitArgument() {
    const argument = arg.trim();
    if (argument.length < 3) {
      setWsError('Argument must be at least 3 characters.');
      return;
    }
    sendTurn(argumentMessage({ debateId: debate._id, argument }), argument);
  }

  async function endDebate() {
    if (!debate || !isActive || aiStreaming) return;
    setEnding(true);
    setWsError(null);
    try {
      await completeDebate(debate._id);
      cleanupWs();
      navigate(`/judge/${debate._id}`);
    } catch (e) {
      setWsError(e?.message || 'Could not end the debate');
      setEnding(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Proctored kind="debate" refId={debate?._id} active={Boolean(isActive)} />
      {loading ? (
        <GlassCard className="p-10 text-white/60">Loading debate…</GlassCard>
      ) : !debate ? (
        <GlassCard className="p-10 text-white/60">{loadError || 'Debate not found.'}</GlassCard>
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
                    Round {roundNumber} / {maxRounds} · You argue <b>{positionLabel(debate.userPosition)}</b>, AI argues{' '}
                    <b>{positionLabel(debate.aiPosition)}</b>
                  </div>
                </div>

                <div className="text-right">
                  <div className="label-mono">Round timer</div>
                  <div className="mt-1 text-4xl sm:text-5xl font-semibold leading-none">
                    <BigTimer seconds={aiStreaming ? null : timerLeft} />
                  </div>
                </div>
              </div>

              <div className="mt-5 h-[420px] sm:h-[520px] overflow-y-auto pr-2">
                <div className="space-y-4">
                  {(debate.rounds || []).map((r) => (
                    <React.Fragment key={r.roundNumber}>
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-neon-cyan/10 border border-neon-cyan/25 px-4 py-3">
                          <div className="text-xs text-white/60">You • Round {r.roundNumber}</div>
                          <div className="mt-1 text-sm leading-relaxed text-white/90 whitespace-pre-wrap">
                            {r.timedOut ? <i className="text-white/50">No argument — time ran out</i> : r.userArgument}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                          <div className="text-xs text-white/60">
                            AI • Round {r.roundNumber}
                            {r.aiSource === 'mock' ? ' • offline practice reply' : ''}
                            <SpeakButton text={r.aiResponse} className="ml-3" />
                          </div>
                          <div className="mt-1 text-sm leading-relaxed text-white/85 whitespace-pre-wrap">{r.aiResponse}</div>
                        </div>
                      </div>
                    </React.Fragment>
                  ))}

                  {aiStreaming ? (
                    <>
                      {pendingArgument ? (
                        <div className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl bg-neon-cyan/10 border border-neon-cyan/25 px-4 py-3 opacity-80">
                            <div className="text-xs text-white/60">You • Round {roundsPlayed + 1}</div>
                            <div className="mt-1 text-sm leading-relaxed text-white/90 whitespace-pre-wrap">{pendingArgument}</div>
                          </div>
                        </div>
                      ) : null}
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
                          <div className="text-xs text-white/60">AI • Round {roundsPlayed + 1}</div>
                          <div className="mt-1 text-sm leading-relaxed text-white/85 flex items-center gap-2">
                            <Spinner />
                            <span className="whitespace-pre-wrap">{aiDraft || 'Thinking…'}</span>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : null}

                  {!debate.rounds?.length && !aiStreaming ? (
                    <div className="text-white/60 text-sm">Write your first argument to begin.</div>
                  ) : null}
                </div>
              </div>

              <div className="mt-5">
                {isActive && roundsRemaining === 0 ? (
                  <div className="mb-3 text-sm text-white/80 bg-white/5 border border-white/10 rounded-xl p-3">
                    All {maxRounds} rounds are done. End the debate to see your results.
                  </div>
                ) : null}

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <div className="text-xs text-white/60 mb-1 flex justify-between">
                      <span>Your argument (Round {roundNumber})</span>
                      <span>{arg.length} / {MAX_ARGUMENT_CHARS}</span>
                    </div>
                    <TextArea
                      className="h-28 sm:h-24"
                      value={arg}
                      maxLength={MAX_ARGUMENT_CHARS}
                      onChange={(e) => setArg(e.target.value)}
                      placeholder="Structure your claim, include evidence, address counterpoints, and ask a question…"
                      disabled={!canSubmit}
                    />
                  </div>

                  <div className="sm:w-40 flex flex-col gap-3">
                    <VoiceButton onText={(t) => setArg((a) => (a ? `${a} ${t}` : t))} disabled={!canSubmit} />
                    <Button disabled={!canSubmit || arg.trim().length < 3} onClick={submitArgument} className="w-full">
                      {aiStreaming ? 'AI replying…' : 'Submit'}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={endDebate}
                      disabled={!isActive || aiStreaming || ending || roundsPlayed === 0}
                      title={roundsPlayed === 0 ? 'Play at least one round first' : undefined}
                    >
                      {ending ? 'Judging…' : 'End Debate'}
                    </Button>
                  </div>
                </div>

                {wsError ? <div className="mt-3 text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{wsError}</div> : null}
                {notice ? <div className="mt-3 text-sm text-amber-100 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">{notice}</div> : null}
                {canSubmit ? <CoachPanel text={arg} className="mt-3" /> : null}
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
                      <div className="text-xs text-neon-cyan/80 font-semibold">{r.timedOut ? 'Timed out' : 'AI + You'}</div>
                    </div>
                    <div className="mt-2 text-sm text-white/80 line-clamp-3">{r.timedOut ? '—' : r.userArgument}</div>
                    <div className="mt-3 text-xs text-white/60">AI response:</div>
                    <div className="mt-1 text-sm text-white/75 line-clamp-3">{r.aiResponse}</div>
                  </div>
                ))}
                {!debate.rounds?.length ? <div className="text-sm text-white/60">No rounds yet.</div> : null}
              </div>
            </GlassCard>

            <GlassCard className="p-5">
              <div className="text-sm font-bold">Judge Preview</div>
              <div className="mt-3 text-sm text-white/70 leading-relaxed">
                When you end the debate, the judge scores you and the AI 0–10 on logic, fact accuracy, persuasiveness,
                communication and rebuttal, picks a winner, and gives you feedback. Missed rounds count against you.
              </div>
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs text-white/60">Rounds played</div>
                <div className="mt-2 text-2xl font-black">{roundsPlayed} / {maxRounds}</div>
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
