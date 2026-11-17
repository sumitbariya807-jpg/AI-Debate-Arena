import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchLive } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { EmptyState, Pill } from '../components/Bits.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Reveal } from '../components/Reveal.jsx';

function RoomCard({ r, live }) {
  return (
    <Link to={`/room/${r.code}`} className="group flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.02] p-5 transition hover:border-ember-400/40 hover:bg-white/[0.04] focus-ring">
      <div className="flex items-center justify-between">
        {live ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-ember-400">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-500 animate-pulse-dot" /> Live · round {r.currentTurn?.roundNumber ?? r.maxRounds}/{r.maxRounds}
          </span>
        ) : (
          <span className="font-mono text-[11px] uppercase tracking-widest text-white/45">Finished</span>
        )}
        {r.quickMatch ? <Pill>Quick match</Pill> : null}
      </div>
      <div className="mt-4 flex-1 font-display text-lg font-semibold leading-snug text-balance">{r.topic.title}</div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span>
          <span className="text-ember-300">{r.players.for.name}</span>
          <span className="text-white/35"> vs </span>
          <span className="text-sage-300">{r.players.against.name}</span>
        </span>
        <span className="text-white/45 transition group-hover:text-white">{live ? 'Watch →' : r.winner === 'draw' ? 'Draw' : `${r.players[r.winner]?.name} won`}</span>
      </div>
    </Link>
  );
}

export function Live() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let timer;
    const load = () =>
      fetchLive()
        .then(setData)
        .catch(() => setData({ live: [], recent: [] }))
        .finally(() => (timer = setTimeout(load, 8000)));
    load();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Spectator mode" title={['Watch live debates.', 'Learn from the floor.']} subtitle="Every live Human vs Human debate is open to watch. Spectators see each turn as it happens but can’t take part." />
      {!data ? (
        <div className="flex items-center gap-3 text-white/60">
          <Spinner /> Loading…
        </div>
      ) : (
        <>
          <div className="label-mono">On now · {data.live.length}</div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.live.length ? (
              data.live.map((r, i) => (
                <Reveal key={r.code} delay={i * 0.04}>
                  <RoomCard r={r} live />
                </Reveal>
              ))
            ) : (
              <div className="sm:col-span-2 lg:col-span-3">
                <EmptyState title="Nobody is debating right now" action={<Link to="/topics" className="text-sm font-semibold text-ember-300">Start one with Quick match →</Link>}>
                  Live debates appear here automatically.
                </EmptyState>
              </div>
            )}
          </div>
          {data.recent.length ? (
            <>
              <div className="label-mono mt-10">Recently finished</div>
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.recent.map((r) => (
                  <RoomCard key={r.code} r={r} />
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
