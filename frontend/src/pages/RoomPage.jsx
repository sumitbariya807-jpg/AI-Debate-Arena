import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Proctored } from '../components/Proctored.jsx';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchRoom, joinRoom, leaveRoom, quickMatch } from '../api/rooms';
import { connectRoom } from '../lib/roomSocket';
import { useAuth } from '../auth/AuthContext.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { BigTimer } from '../components/RollingNumber.jsx';
import { CoachPanel } from '../components/Coach.jsx';
import { VoiceButton } from '../components/VoiceInput.jsx';
import { inviteToRoom } from '../api/practice';
import { Input } from '../components/Input.jsx';

const MAX_TURN_CHARS = 2000; // matches backend/src/models/Room.js
const METRICS = [
  ['logic', 'Logic'],
  ['factAccuracy', 'Fact accuracy'],
  ['persuasiveness', 'Persuasiveness'],
  ['communication', 'Communication'],
  ['rebuttal', 'Rebuttal'],
];
const sideLabel = (s) => (s === 'for' ? 'FOR' : 'AGAINST');
const other = (s) => (s === 'for' ? 'against' : 'for');
const fmt = (v) => (typeof v === 'number' ? v.toFixed(1) : '—');

function formatSeconds(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function SideTag({ side }) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider ${
        side === 'for' ? 'bg-neon-cyan/15 text-neon-cyan border border-neon-cyan/30' : 'bg-neon-pink/15 text-neon-pink border border-neon-pink/30'
      }`}
    >
      {sideLabel(side)}
    </span>
  );
}

function PlayerCard({ side, player, online, isYou, active }) {
  return (
    <div className={`flex-1 rounded-2xl border p-3 ${active ? 'border-white/30 bg-white/10' : 'border-white/10 bg-white/5'}`}>
      <div className="flex items-center justify-between gap-2">
        <SideTag side={side} />
        <span className={`inline-flex items-center gap-1.5 text-xs ${online ? 'text-emerald-300' : 'text-white/40'}`}>
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-white/30'}`} />
          {player?.userId ? (online ? 'online' : 'offline') : 'waiting'}
        </span>
      </div>
      <div className="mt-2 font-semibold truncate">
        {player?.name || 'Waiting for opponent…'}
        {isYou ? <span className="ml-1 text-xs text-white/50">(you)</span> : null}
      </div>
    </div>
  );
}

export function RoomPage() {
  const { code: rawCode } = useParams();
  const code = String(rawCode || '').toUpperCase();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [online, setOnline] = useState([]);
  const [conn, setConn] = useState('connecting');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);
  const [spectators, setSpectators] = useState(0);
  const [inviteName, setInviteName] = useState('');
  const [inviteMsg, setInviteMsg] = useState(null);
  const [now, setNow] = useState(Date.now());
  const clockOffset = useRef(0);
  const socketRef = useRef(null);

  const applyRoom = useCallback((r) => {
    if (r?.serverTime) clockOffset.current = new Date(r.serverTime).getTime() - Date.now();
    setRoom(r);
  }, []);

  // Initial load over REST (also tells non-players whether they can join)
  useEffect(() => {
    let mounted = true;
    fetchRoom(code)
      .then((r) => mounted && applyRoom(r))
      .catch((e) => mounted && setLoadError(e?.message || 'Could not load this room'));
    return () => {
      mounted = false;
    };
  }, [code, applyRoom]);

  // Live connection once we're a player
  const isPlayer = Boolean(room?.you);
  const canWatch = Boolean(room) && (isPlayer || room.status !== 'waiting');
  useEffect(() => {
    if (!canWatch) return undefined;
    const sock = connectRoom(code, {
      onState: (r) => {
        applyRoom(r);
        setSending(false);
      },
      onPresence: (ids, extra) => {
        setOnline(ids);
        setSpectators(extra?.spectators || 0);
      },
      onStatus: setConn,
      onTurnAccepted: ({ late }) => {
        setText('');
        if (late) setNotice('Your argument arrived after the timer ran out, so this turn counted as missed.');
      },
      onError: ({ error: msg }) => {
        setSending(false);
        setError(msg || 'Something went wrong');
      },
    });
    socketRef.current = sock;
    return () => sock.close();
  }, [code, canWatch, applyRoom]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function sendInvite(e) {
    e.preventDefault();
    setInviteMsg(null);
    try {
      const r = await inviteToRoom(room.code, inviteName.trim());
      setInviteMsg({ ok: true, text: `Invitation sent to ${r.invited}. They’ll see it on their dashboard.` });
      setInviteName('');
    } catch (err) {
      setInviteMsg({ ok: false, text: err?.message || 'Could not invite' });
    }
  }

  async function onJoin() {
    setError(null);
    try {
      applyRoom(await joinRoom(code));
    } catch (e) {
      setError(e?.message || 'Could not join');
    }
  }

  // Start a new quick-match search (any topic) and move to its room.
  async function searchAgain(topicId = null) {
    setError(null);
    try {
      const { room: next } = await quickMatch(topicId);
      setRoom(null);
      navigate(`/room/${next.code}`);
    } catch (e) {
      setError(e?.message || 'Could not start a new search');
    }
  }

  async function onLeave() {
    const waiting = room.status === 'waiting';
    // Stopping a quick-match search needs no confirmation: nothing is lost.
    if (!(waiting && room.quickMatch)) {
      const msg = waiting ? 'Cancel this room? Your code will stop working.' : 'Forfeit this debate? Your opponent will win.';
      if (!window.confirm(msg)) return;
    }
    try {
      applyRoom(await leaveRoom(code));
    } catch (e) {
      setError(e?.message || 'Could not leave the room');
    }
  }

  function onSubmit() {
    const body = text.trim();
    if (body.length < 3) return setError('Argument must be at least 3 characters.');
    setError(null);
    setNotice(null);
    if (!socketRef.current?.sendTurn(body)) return setError('Not connected. Reconnecting…');
    setSending(true);
  }

  async function copy(value, what) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12">
        <GlassCard className="p-8">
          <div className="text-lg font-bold">Can’t open room {code}</div>
          <p className="mt-2 text-white/70">{loadError}</p>
          <Link to="/join" className="mt-4 inline-block underline text-white/80">
            Enter a different code
          </Link>
        </GlassCard>
      </div>
    );
  }
  if (!room) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <GlassCard className="p-8 text-white/60">Loading room…</GlassCard>
      </div>
    );
  }

  const you = room.you;
  const myTurn = room.status === 'active' && room.currentTurn?.side === you;
  const deadlineMs = room.currentTurn?.deadline ? new Date(room.currentTurn.deadline).getTime() : null;
  const left = deadlineMs ? Math.max(0, Math.ceil((deadlineMs - (now + clockOffset.current)) / 1000)) : null;
  const expiresLeft = room.expiresAt ? Math.max(0, Math.ceil((new Date(room.expiresAt).getTime() - (now + clockOffset.current)) / 1000)) : null;
  const inviteLink = `${window.location.origin}/join?code=${room.code}`;
  const isOnline = (side) => {
    const id = room.players[side]?.userId;
    return Boolean(id) && (online.includes(id) || (side === you && conn === 'open'));
  };
  const roundsByNumber = Array.from({ length: room.maxRounds }, (_, i) => ({
    n: i + 1,
    turns: room.turns.filter((t) => t.roundNumber === i + 1),
  })).filter((r) => r.turns.length);
  const feedbackFor = (n) => room.judge?.roundFeedback?.find((f) => f.roundNumber === n)?.comment;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-4">
      <Proctored kind="room" refId={room.code} active={Boolean(you) && room.status === 'active'} />
      <GlassCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-white/60 uppercase tracking-widest">
              Human vs Human · Room {room.code}
            </div>
            <h1 className="mt-2 text-xl sm:text-2xl font-black leading-snug">{room.topic.title}</h1>
            {room.topic.description ? <p className="mt-1 text-sm text-white/65">{room.topic.description}</p> : null}
          </div>
          {you && ['waiting', 'active'].includes(room.status) ? (
            <Button variant="ghost" onClick={onLeave}>
              {room.status === 'waiting' ? (room.quickMatch ? 'Stop searching' : 'Cancel room') : 'Forfeit'}
            </Button>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          {['for', 'against'].map((s) => (
            <PlayerCard
              key={s}
              side={s}
              player={room.players[s]}
              online={isOnline(s)}
              isYou={you === s}
              active={room.status === 'active' && room.currentTurn?.side === s}
            />
          ))}
        </div>

        {!you && room.status !== 'waiting' ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-white/70">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-500 animate-pulse-dot" /> You’re watching as a spectator.
          </div>
        ) : null}
        {spectators > 0 ? <div className="mt-2 text-xs text-white/45">👁 {spectators} watching</div> : null}

        {you && conn === 'reconnecting' ? (
          <div className="mt-3 text-sm text-amber-100 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center gap-2">
            <Spinner /> Connection lost. Reconnecting…
          </div>
        ) : null}
      </GlassCard>

      {/* Not a player yet */}
      {!you && room.status === 'waiting' ? (
        <GlassCard className="p-6 text-center">
          <div className="text-lg font-bold">{room.players[room.players.for.userId ? 'for' : 'against'].name} invited you to debate</div>
          <p className="mt-2 text-white/70">
            You’ll argue <b>{sideLabel(room.players.for.userId ? 'against' : 'for')}</b> the motion · {room.maxRounds} round
            {room.maxRounds === 1 ? '' : 's'} · {Math.round(room.turnTimeLimitSec / 60)} min per turn
          </p>
          <Button className="mt-4" onClick={onJoin}>
            Join debate
          </Button>
        </GlassCard>
      ) : null}

      {/* Quick match: searching for an opponent */}
      {you && room.status === 'waiting' && room.quickMatch ? (
        <GlassCard className="p-6 text-center">
          {expiresLeft === 0 ? (
            <>
              <div className="text-lg font-bold">No opponent found this time</div>
              <p className="mt-2 text-white/70">Nobody else was looking for a match. Try again, or debate the AI instead.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button onClick={() => searchAgain(null)}>Search again (any topic)</Button>
                <Link to="/topics">
                  <Button variant="ghost">Back to topics</Button>
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="inline-flex items-center gap-3 text-lg font-bold">
                <Spinner /> Looking for an opponent…
              </div>
              <div className="mt-2 text-sm text-white/60">
                Searching for{' '}
                {formatSeconds(Math.max(0, Math.floor((now + clockOffset.current - new Date(room.createdAt).getTime()) / 1000)))}
                {expiresLeft !== null ? <span> · gives up in {formatSeconds(expiresLeft)}</span> : null}
              </div>
              <div className="mt-3 text-xs text-white/50">
                You’ll argue <b>{sideLabel(you)}</b> · {room.maxRounds} rounds · {Math.round(room.turnTimeLimitSec / 60)} min per turn. The debate
                starts automatically when someone is found; keep this page open.
              </div>
              <div className="mt-4 text-xs text-white/50">
                Or invite a friend with code <span className="font-bold tracking-widest text-white/80 select-all">{room.code}</span>
              </div>
            </>
          )}
        </GlassCard>
      ) : null}

      {/* Waiting for a friend */}
      {you && room.status === 'waiting' && !room.quickMatch ? (
        <GlassCard className="p-6 text-center">
          <div className="text-sm text-white/70">Share this code with your opponent</div>
          <div className="mt-3 text-4xl sm:text-5xl font-black tracking-[0.35em] text-neon-cyan select-all">{room.code}</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="ghost" onClick={() => copy(room.code, 'code')}>
              {copied === 'code' ? 'Copied!' : 'Copy code'}
            </Button>
            <Button variant="ghost" onClick={() => copy(inviteLink, 'link')}>
              {copied === 'link' ? 'Copied!' : 'Copy invite link'}
            </Button>
          </div>
          <form onSubmit={sendInvite} className="mx-auto mt-5 flex max-w-sm gap-2">
            <label htmlFor="invite-user" className="sr-only">Invite by username</label>
            <Input id="invite-user" value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Invite by username" maxLength={30} />
            <Button type="submit" variant="ghost" disabled={!inviteName.trim()}>Invite</Button>
          </form>
          {inviteMsg ? <div className={`mt-2 text-xs ${inviteMsg.ok ? 'text-sage-300' : 'text-ember-300'}`}>{inviteMsg.text}</div> : null}
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-white/60">
            <Spinner /> Waiting for someone to join
            {expiresLeft !== null ? <span>· expires in {formatSeconds(expiresLeft)}</span> : null}
          </div>
          <div className="mt-2 text-xs text-white/50">
            You argue <b>{sideLabel(you)}</b> · {room.maxRounds} round{room.maxRounds === 1 ? '' : 's'} · {Math.round(room.turnTimeLimitSec / 60)} min per turn
          </div>
        </GlassCard>
      ) : null}

      {/* Live debate */}
      {room.status !== 'waiting' && room.status !== 'cancelled' ? (
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-4">
            {room.status === 'active' ? (
              <GlassCard className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-white/60">
                      Round {room.currentTurn.roundNumber} / {room.maxRounds}
                    </div>
                    <div className="mt-1 text-lg font-black">
                      {myTurn ? 'Your turn' : `Waiting for ${room.players[room.currentTurn.side].name}`}{' '}
                      <SideTag side={room.currentTurn.side} />
                    </div>
                  </div>
                  <div className="text-4xl sm:text-5xl font-semibold leading-none" aria-label="Time left in this turn">
                    <BigTimer seconds={left} />
                  </div>
                </div>

                {myTurn ? (
                  <div className="mt-4">
                    <div className="text-xs text-white/60 mb-1 flex justify-between">
                      <span>
                        {room.turns.length ? 'Answer your opponent and push your case' : 'Open the debate with your strongest case'}
                      </span>
                      <span>
                        {text.length} / {MAX_TURN_CHARS}
                      </span>
                    </div>
                    <TextArea
                      className="h-32"
                      value={text}
                      maxLength={MAX_TURN_CHARS}
                      onChange={(e) => setText(e.target.value)}
                      disabled={sending}
                      placeholder="Make your argument…"
                    />
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <VoiceButton onText={(t) => setText((a) => (a ? `${a} ${t}` : t))} disabled={sending} />
                      <Button onClick={onSubmit} disabled={sending || text.trim().length < 3 || conn !== 'open'}>
                        {sending ? 'Sending…' : 'Submit argument'}
                      </Button>
                    </div>
                    <CoachPanel text={text} className="mt-3" />
                  </div>
                ) : (
                  <div className="mt-3 text-sm text-white/60">
                    You’ll be able to write when it’s your turn. Turns that run out of time count as missed.
                  </div>
                )}
              </GlassCard>
            ) : null}

            {room.status === 'judging' ? (
              <GlassCard className="p-6 flex items-center gap-3">
                <Spinner />
                <div>
                  <div className="font-bold">The judge is scoring the debate…</div>
                  <div className="text-sm text-white/60">Results will appear here for both of you.</div>
                </div>
              </GlassCard>
            ) : null}

            {room.status === 'completed' || room.status === 'abandoned' ? (
              <GlassCard className="p-6">
                <div className="text-xs text-white/60 uppercase tracking-widest">Result</div>
                <div className="mt-2 text-2xl font-black">
                  {room.winner === 'draw'
                    ? 'Draw'
                    : room.winner === you
                      ? 'You win! 🏆'
                      : you
                        ? `${room.players[room.winner].name} wins`
                        : `${sideLabel(room.winner)} wins`}
                </div>
                {room.status === 'abandoned' ? (
                  <p className="mt-2 text-white/70">
                    {room.forfeitedBy === you ? 'You forfeited this debate.' : `${room.players[room.forfeitedBy]?.name || 'Your opponent'} forfeited.`}
                  </p>
                ) : null}

                {room.scores ? (
                  <>
                    <div className="mt-3 text-sm text-white/70">
                      {room.judge?.source === 'gemini'
                        ? `Judged by AI${room.judge.model ? ` · ${room.judge.model}` : ''}`
                        : 'Estimated by automatic text checks (AI judge unavailable)'}
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-white/60 uppercase tracking-widest">
                            <th className="py-2 text-left">Criterion</th>
                            {['for', 'against'].map((s) => (
                              <th key={s} className="py-2 text-right">
                                {room.players[s].name}
                                {s === you ? ' (you)' : ''}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {METRICS.map(([k, label]) => (
                            <tr key={k} className="border-t border-white/5">
                              <td className="py-2 text-white/80">{label}</td>
                              <td className="py-2 text-right font-semibold">{fmt(room.scores.for?.[k])}</td>
                              <td className="py-2 text-right font-semibold">{fmt(room.scores.against?.[k])}</td>
                            </tr>
                          ))}
                          <tr className="border-t border-white/10">
                            <td className="py-2 font-bold">Overall</td>
                            <td className="py-2 text-right font-black">{fmt(room.scores.for?.overall)}</td>
                            <td className="py-2 text-right font-black">{fmt(room.scores.against?.overall)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    {room.judge?.summary ? <p className="mt-4 text-sm text-white/80 leading-relaxed">{room.judge.summary}</p> : null}
                    {you && room.feedback?.[you] ? (
                      <div className="mt-4 grid sm:grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-semibold text-emerald-200/80 uppercase tracking-widest">What worked for you</div>
                          <ul className="mt-2 space-y-1 text-sm text-white/80 list-disc pl-5">
                            {(room.feedback[you].strengths || []).map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                            {!room.feedback[you].strengths?.length ? <li className="list-none -ml-5 text-white/60">—</li> : null}
                          </ul>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-amber-200/80 uppercase tracking-widest">To improve</div>
                          <ul className="mt-2 space-y-1 text-sm text-white/80 list-disc pl-5">
                            {(room.feedback[you].improvements || []).map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                            {!room.feedback[you].improvements?.length ? (
                              <li className="list-none -ml-5 text-white/60">Nothing major this time. Keep it up.</li>
                            ) : null}
                          </ul>
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-2">
                  <Link to="/topics">
                    <Button>New debate</Button>
                  </Link>
                </div>
              </GlassCard>
            ) : null}

            {error ? <div className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div> : null}
            {notice ? <div className="text-sm text-amber-100 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">{notice}</div> : null}
          </div>

          <div className="lg:col-span-4">
            <GlassCard className="p-5">
              <div className="text-sm font-bold">Transcript</div>
              <div className="mt-3 space-y-4 max-h-[640px] overflow-y-auto pr-1">
                {roundsByNumber.length ? (
                  roundsByNumber.map(({ n, turns }) => (
                    <div key={n}>
                      <div className="text-xs text-white/50 uppercase tracking-widest">Round {n}</div>
                      <div className="mt-2 space-y-2">
                        {turns.map((t) => (
                          <div key={t.side} className="rounded-xl border border-white/10 bg-white/5 p-3">
                            <div className="flex items-center gap-2 text-xs text-white/60">
                              <SideTag side={t.side} />
                              <span>
                                {room.players[t.side].name}
                                {t.side === you ? ' (you)' : ''}
                              </span>
                            </div>
                            <div className="mt-2 text-sm text-white/85 whitespace-pre-wrap">
                              {t.timedOut ? <i className="text-white/50">No argument — time ran out</i> : t.text}
                            </div>
                          </div>
                        ))}
                      </div>
                      {feedbackFor(n) ? <div className="mt-2 text-xs text-white/60">Judge: {feedbackFor(n)}</div> : null}
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-white/60">No arguments yet. {sideLabel(room.currentTurn?.side || 'for')} opens the debate.</div>
                )}
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}

      {room.status === 'cancelled' ? (
        <GlassCard className="p-6">
          <div className="text-lg font-bold">{room.quickMatch ? 'Search stopped' : 'This room was cancelled'}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            {room.quickMatch ? (
              <>
                <Button onClick={() => searchAgain(room.topic.id)}>Search this topic again</Button>
                <Button variant="ghost" onClick={() => searchAgain(null)}>
                  Search any topic
                </Button>
              </>
            ) : null}
            <Link to="/topics">
              <Button variant="ghost">Back to topics</Button>
            </Link>
          </div>
          {error ? <div className="mt-3 text-sm text-red-200">{error}</div> : null}
        </GlassCard>
      ) : null}

      {!you && room.status === 'waiting' && error ? (
        <div className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div>
      ) : null}
    </div>
  );
}
