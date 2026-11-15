import React, { useEffect, useMemo, useState } from 'react';
import { Doughnut, Line, Bar } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, LinearScale, CategoryScale, PointElement, LineElement, BarElement } from 'chart.js';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { fetchMyDebates } from '../api/debates';
import { GlassCard } from '../components/GlassCard.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';

ChartJS.register(ArcElement, Tooltip, Legend, LinearScale, CategoryScale, PointElement, LineElement, BarElement);

function safeNumber(n) {
  return Number.isFinite(Number(n)) ? Number(n) : 0;
}

export function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [debates, setDebates] = useState([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const r = await fetchMyDebates();
        if (mounted) setDebates(r);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const stats = useMemo(() => {
    const completed = debates.filter((d) => d.completedAt);
    const totalDebates = completed.length;
    const wins = completed.filter((d) => d.winner === 'user').length;
    const losses = completed.filter((d) => d.winner === 'ai').length;
    const draws = Math.max(0, totalDebates - wins - losses);
    const winRate = totalDebates ? (wins / totalDebates) * 100 : 0;
    const avg = totalDebates
      ? completed.reduce((acc, d) => acc + safeNumber(d.score?.overall), 0) / totalDebates
      : 0;

    const sorted = completed.slice().sort((a, b) => +new Date(a.completedAt) - +new Date(b.completedAt));
    const labels = sorted.map((d) => new Date(d.completedAt).toLocaleDateString());
    const scoreSeries = sorted.map((d) => safeNumber(d.score?.overall));

    const recent = completed
      .slice()
      .sort((a, b) => +new Date(b.completedAt) - +new Date(a.completedAt))
      .slice(0, 8);

    return { completed, totalDebates, wins, losses, draws, winRate, avg, labels, scoreSeries, recent };
  }, [debates]);

  const options = {
    responsive: true,
    plugins: {
      legend: { labels: { color: 'rgba(255,255,255,0.7)' } },
      tooltip: { enabled: true },
    },
    scales: {
      x: { ticks: { color: 'rgba(255,255,255,0.65)' }, grid: { color: 'rgba(255,255,255,0.06)' } },
      y: { ticks: { color: 'rgba(255,255,255,0.65)' }, grid: { color: 'rgba(255,255,255,0.06)' }, suggestedMax: 10, suggestedMin: 0 },
    },
  };

  const doughnutData = {
    labels: ['Wins', 'Losses', 'Draws'],
    datasets: [
      {
        data: [stats.wins, stats.losses, stats.draws],
        backgroundColor: ['rgba(34,211,238,0.85)', 'rgba(244,114,182,0.65)', 'rgba(167,139,250,0.65)'],
        borderColor: 'rgba(0,0,0,0)',
      },
    ],
  };

  const lineData = {
    labels: stats.labels,
    datasets: [
      {
        label: 'Overall Score',
        data: stats.scoreSeries,
        borderColor: 'rgba(34,211,238,0.9)',
        backgroundColor: 'rgba(34,211,238,0.15)',
        tension: 0.35,
        pointRadius: 3,
      },
    ],
  };

  const barData = {
    labels: stats.recent.map((d) => new Date(d.completedAt).toLocaleDateString()),
    datasets: [
      {
        label: 'Recent Overall Scores',
        data: stats.recent.map((d) => safeNumber(d.score?.overall)),
        backgroundColor: 'rgba(167,139,250,0.35)',
        borderColor: 'rgba(167,139,250,0.8)',
        borderWidth: 1,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Your performance" title="Dashboard" subtitle="Total debates, wins, losses, win rate, average score, and recent debate history." />

      {loading ? (
        <GlassCard className="p-8 text-white/60">Loading dashboard…</GlassCard>
      ) : (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <GlassCard className="p-5">
              <div className="text-xs text-white/60">Total Debates</div>
              <div className="mt-2 text-3xl font-black">{stats.totalDebates}</div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-xs text-white/60">Wins</div>
              <div className="mt-2 text-3xl font-black text-neon-cyan">{stats.wins}</div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-xs text-white/60">Losses</div>
              <div className="mt-2 text-3xl font-black text-neon-pink">{stats.losses}</div>
            </GlassCard>
            <GlassCard className="p-5">
              <div className="text-xs text-white/60">Win Rate</div>
              <div className="mt-2 text-3xl font-black">{stats.winRate.toFixed(1)}%</div>
            </GlassCard>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <GlassCard className="p-5 lg:col-span-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/60">Average Score</div>
                  <div className="mt-2 text-3xl font-black">{stats.avg.toFixed(1)}</div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white/70">0–10</div>
              </div>
              <div className="mt-5">
                <Doughnut data={doughnutData} options={{ ...options, cutout: '70%' }} />
              </div>
            </GlassCard>

            <GlassCard className="p-5 lg:col-span-2">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-xs text-white/60">Score Trend</div>
                  <div className="mt-1 text-lg font-black">Overall scores over time</div>
                </div>
                <div className="text-xs text-white/60">{stats.completed?.length ? 'Completed debates only' : 'No completed debates yet'}</div>
              </div>
              <div className="mt-4">
                {stats.completed.length ? (
                  <Line data={lineData} options={options} />
                ) : (
                  <div className="h-64 flex items-center justify-center text-white/60">Complete a debate to see trends.</div>
                )}
              </div>
            </GlassCard>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <GlassCard className="p-5 lg:col-span-2">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-xs text-white/60">Recent Debates</div>
                  <div className="mt-1 text-lg font-black">Quick look</div>
                </div>
                <div className="text-xs text-white/60">Click to view debate + judge results</div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-white/60 uppercase tracking-widest">
                      <th className="py-3 text-left">Topic</th>
                      <th className="py-3 text-left">Winner</th>
                      <th className="py-3 text-left">Overall</th>
                      <th className="py-3 text-left">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recent.length ? (
                      stats.recent.map((d) => (
                        <motion.tr
                          key={d._id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35 }}
                          className="border-t border-white/5"
                        >
                          <td className="py-4 text-white/90 font-semibold">{d.topicId?.title || '—'}</td>
                          <td className="py-4">
                            <span
                              className={
                                d.winner === 'user'
                                  ? 'text-neon-cyan font-bold'
                                  : d.winner === 'ai'
                                    ? 'text-neon-pink font-bold'
                                    : 'text-neon-purple font-bold'
                              }
                            >
                              {d.winner}
                            </span>
                          </td>
                          <td className="py-4 text-white/90 font-bold">{safeNumber(d.score?.overall).toFixed(1)}</td>
                          <td className="py-4">
                            <Link to={`/judge/${d._id}`} className="text-neon-cyan/90 hover:underline">
                              View
                            </Link>
                          </td>
                        </motion.tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-8 text-white/60">No completed debates found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </GlassCard>

            <GlassCard className="p-5">
              <div className="text-xs text-white/60">Recent Overall (Bars)</div>
              <div className="mt-1 text-lg font-black">Snapshot</div>
              <div className="mt-4">
                {stats.recent.length ? (
                  <Bar data={barData} options={options} />
                ) : (
                  <div className="h-64 flex items-center justify-center text-white/60">—</div>
                )}
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}

