import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchLeaderboard } from '../api/leaderboard';
import { fetchXpBoard, fetchEloBoard } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Avatar, EmptyState, Pill } from '../components/Bits.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const TABS = [
  { key: 'overall', label: 'Overall', hint: 'Average judge score (min. 3 debates)' },
  { key: 'week', label: 'This week', hint: 'XP earned in the last 7 days' },
  { key: 'month', label: 'This month', hint: 'XP earned in the last 30 days' },
  { key: 'elo', label: 'Live rating', hint: 'Elo from Human vs Human debates' },
];

async function load(tab) {
  if (tab === 'overall') {
    const r = await fetchLeaderboard();
    return { rows: r.leaderboard.map((x) => ({ ...x, primary: x.averageScore.toFixed(1), secondary: `${x.wins} wins · ${x.totalDebates} debates` })), extra: r.unrankedPlayers ? `${r.unrankedPlayers} more players are working toward ${r.minDebates} debates.` : '' };
  }
  if (tab === 'elo') {
    const r = await fetchEloBoard();
    return { rows: r.leaderboard.map((x) => ({ ...x, primary: x.elo, secondary: `${x.wins}/${x.games} wins`, league: x.league })) };
  }
  const r = await fetchXpBoard(tab);
  return { rows: r.leaderboard.map((x) => ({ ...x, primary: `${x.xp} XP`, secondary: `Level ${x.level}` })) };
}

export function Leaderboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('overall');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setData(null);
    setError(null);
    load(tab).then(setData).catch((e) => setError(e?.message || 'Could not load the leaderboard'));
  }, [tab]);

  const rows = data?.rows || [];
  const podium = rows.slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Rankings" title={['Leaderboard.', 'Who argues best.']} subtitle={TABS.find((t) => t.key === tab).hint} />

      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition focus-ring ${tab === t.key ? 'bg-stone-100 text-ink' : 'border border-white/12 text-white/70 hover:bg-white/[0.06]'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? <div className="text-ember-300">{error}</div> : null}
      {!data && !error ? (
        <div className="flex items-center gap-3 text-white/60"><Spinner /> Loading…</div>
      ) : rows.length === 0 ? (
        <EmptyState title="No one here yet">{tab === 'elo' ? 'Play a live debate to get a rating.' : 'Complete a debate or a practice session to get on the board.'}</EmptyState>
      ) : (
        <>
          {/* Podium */}
          <div className="grid gap-3 sm:grid-cols-3">
            {podium.map((r, i) => (
              <motion.div
                key={String(r.userId)}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className={`relative overflow-hidden rounded-3xl p-6 ${i === 0 ? 'bg-ember-400 text-ink' : 'border border-white/[0.08] bg-white/[0.03]'}`}
              >
                <div className={`font-display text-6xl font-semibold leading-none ${i === 0 ? 'text-ink/20' : 'text-white/10'}`}>{String(i + 1).padStart(2, '0')}</div>
                <div className="mt-4 flex items-center gap-3">
                  <Avatar name={r.username} color={r.avatarColor || (i === 0 ? 'stone' : 'amber')} size={40} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{r.username}</div>
                    <div className={`text-xs ${i === 0 ? 'text-ink/60' : 'text-white/50'}`}>{r.secondary}</div>
                  </div>
                </div>
                <div className="mt-4 font-display text-3xl font-semibold">{r.primary}</div>
                {r.league ? <div className={`mt-1 text-xs ${i === 0 ? 'text-ink/60' : 'text-white/50'}`}>{r.league.name} league</div> : null}
              </motion.div>
            ))}
          </div>

          {/* Rest */}
          {rows.length > 3 ? (
            <div className="mt-4 divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
              {rows.slice(3).map((r, i) => {
                const me = String(user?._id) === String(r.userId);
                return (
                  <div key={String(r.userId)} className={`flex items-center gap-4 px-5 py-3 ${me ? 'bg-ember-400/[0.06]' : ''}`}>
                    <span className="w-8 font-mono text-sm text-white/40">{String(i + 4).padStart(2, '0')}</span>
                    <Avatar name={r.username} color={r.avatarColor} size={30} />
                    <span className="min-w-0 flex-1 truncate">
                      {r.username}
                      {me ? <span className="ml-2 text-xs text-white/45">(you)</span> : null}
                    </span>
                    <span className="hidden text-sm text-white/45 sm:inline">{r.secondary}</span>
                    {r.league ? <Pill>{r.league.name}</Pill> : null}
                    <span className="w-20 text-right font-display">{r.primary}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
          {data.extra ? <div className="mt-4 text-xs text-white/45">{data.extra}</div> : null}
        </>
      )}
    </div>
  );
}
