import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchLeaderboard } from '../api/leaderboard';
import { GlassCard } from '../components/GlassCard.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export function Leaderboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({ leaderboard: [], minDebates: 3, unrankedPlayers: 0 });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const r = await fetchLeaderboard();
        if (mounted) setData({ leaderboard: r.leaderboard || [], minDebates: r.minDebates ?? 3, unrankedPlayers: r.unrankedPlayers || 0 });
      } catch (e) {
        if (mounted) setError(e?.message || 'Could not load the leaderboard');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const rows = data.leaderboard;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader
        kicker="Ranked"
        title="Leaderboard"
        subtitle={`Ranked by average judge score, then wins. Players need at least ${data.minDebates} completed debates to appear.`}
      />

      <GlassCard className="p-5 sm:p-6 overflow-hidden">
        {error ? <div className="mb-4 text-sm text-red-200">{error}</div> : null}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-white/60 uppercase tracking-widest">
                <th className="py-3 pr-3">Rank</th>
                <th className="py-3 pr-3">Username</th>
                <th className="py-3 pr-3">Avg Score</th>
                <th className="py-3 pr-3">Wins</th>
                <th className="py-3 pr-3 hidden sm:table-cell">Win Rate</th>
                <th className="py-3 pr-3 hidden sm:table-cell">Debates</th>
                <th className="py-3 hidden md:table-cell">Best</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-6 text-white/60">
                    Loading…
                  </td>
                </tr>
              ) : rows.length ? (
                rows.map((r, i) => {
                  const isMe = user?._id && String(user._id) === String(r.userId);
                  return (
                    <motion.tr
                      key={r.userId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03, duration: 0.35 }}
                      className={`border-t border-white/5 ${isMe ? 'bg-neon-cyan/5' : ''}`}
                    >
                      <td className="py-4 pr-3">
                        <span className={`font-bold ${i === 0 ? 'text-neon-cyan' : i === 1 ? 'text-neon-purple' : i === 2 ? 'text-neon-pink' : 'text-white/90'}`}>
                          {i + 1}
                        </span>
                      </td>
                      <td className="py-4 pr-3 text-white/90 font-semibold">
                        {r.username}
                        {isMe ? <span className="ml-2 text-xs text-white/50">(you)</span> : null}
                      </td>
                      <td className="py-4 pr-3 text-white/90 font-bold">{r.averageScore.toFixed(1)}</td>
                      <td className="py-4 pr-3 text-white/70">{r.wins}</td>
                      <td className="py-4 pr-3 text-white/70 hidden sm:table-cell">{Math.round(r.winRate)}%</td>
                      <td className="py-4 pr-3 text-white/70 hidden sm:table-cell">{r.totalDebates}</td>
                      <td className="py-4 text-white/70 hidden md:table-cell">{r.bestScore.toFixed(1)}</td>
                    </motion.tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-6 text-white/60">
                    No ranked players yet. Complete {data.minDebates} debates to get on the board.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && data.unrankedPlayers > 0 ? (
          <div className="mt-4 text-xs text-white/50">
            {data.unrankedPlayers} more player{data.unrankedPlayers === 1 ? ' is' : 's are'} still working toward {data.minDebates} completed debates.
          </div>
        ) : null}
      </GlassCard>
    </div>
  );
}
