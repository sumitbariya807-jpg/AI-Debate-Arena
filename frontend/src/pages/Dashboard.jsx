import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Radar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, RadialLinearScale, PointElement, LineElement, Filler, Tooltip, CategoryScale, LinearScale } from 'chart.js';
import { fetchMyDebates } from '../api/debates';
import { fetchProgress, fetchDna, fetchCareer, fetchMyRooms, fetchInvites, declineInvite, fetchAnalytics, fetchPlan, setPlanTask } from '../api/practice';
import { TaskRow } from './StudyPlan.jsx';
import { joinRoom } from '../api/rooms';
import { useAuth } from '../auth/AuthContext.jsx';
import { RollingNumber } from '../components/RollingNumber.jsx';
import { Ring, Meter, Stat, Pill, EmptyState, Avatar } from '../components/Bits.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { Button } from '../components/Button.jsx';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, CategoryScale, LinearScale);

const CRIT = [['logic', 'Logic'], ['factAccuracy', 'Facts'], ['persuasiveness', 'Persuasion'], ['communication', 'Clarity'], ['rebuttal', 'Rebuttal']];
const card = 'rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6';
const AMBER = '#E8A06A';
const GRID = 'rgba(244,237,228,0.08)';
const TICK = 'rgba(244,237,228,0.5)';

function Badges({ list }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {list.map((b) => (
        <div
          key={b.key}
          title={`${b.name}: ${b.description}`}
          className={`grid aspect-square place-items-center rounded-2xl border text-2xl transition ${b.earned ? 'border-ember-400/30 bg-ember-400/10' : 'border-white/[0.06] bg-white/[0.02] opacity-30 grayscale'}`}
        >
          <span aria-hidden="true">{b.icon}</span>
          <span className="sr-only">{b.name}{b.earned ? ' (earned)' : ' (locked)'}</span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [progress, setProgress] = useState(null);
  const [dna, setDna] = useState(null);
  const [career, setCareer] = useState(null);
  const [debates, setDebates] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [invites, setInvites] = useState([]);

  const [analytics, setAnalytics] = useState(null);
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    fetchProgress().then(setProgress).catch(() => {});
    fetchDna().then(setDna).catch(() => {});
    fetchCareer().then(setCareer).catch(() => {});
    fetchAnalytics().then(setAnalytics).catch(() => {});
    fetchPlan().then(setPlan).catch(() => {});
    fetchMyDebates().then((d) => setDebates(d || [])).catch(() => {});
    fetchMyRooms().then(setRooms).catch(() => {});
    fetchInvites().then(setInvites).catch(() => {});
  }, []);

  const completed = debates.filter((d) => d.completedAt && d.score);
  const trend = useMemo(() => [...completed].reverse().slice(-12), [completed]);
  const history = useMemo(() => {
    const ai = completed.map((d) => ({
      key: d._id,
      when: d.completedAt,
      title: d.topicId?.title || 'Debate',
      kind: 'vs AI',
      result: d.winner === 'user' ? 'Won' : d.winner === 'ai' ? 'Lost' : 'Draw',
      score: d.score?.overall,
      to: `/judge/${d._id}`,
    }));
    const hvh = rooms
      .filter((r) => ['completed', 'abandoned'].includes(r.status))
      .map((r) => ({
        key: r.code,
        when: r.completedAt,
        title: r.topic.title,
        kind: `vs ${r.players[r.you === 'for' ? 'against' : 'for']?.name || 'player'}`,
        result: r.winner === 'draw' ? 'Draw' : r.winner === r.you ? 'Won' : 'Lost',
        score: r.scores?.[r.you]?.overall,
        to: `/room/${r.code}`,
      }));
    return [...ai, ...hvh].sort((a, b) => new Date(b.when) - new Date(a.when)).slice(0, 8);
  }, [completed, rooms]);

  async function acceptInvite(inv) {
    try {
      await joinRoom(inv.roomCode);
      navigate(`/room/${inv.roomCode}`);
    } catch {
      setInvites((xs) => xs.filter((x) => x.id !== inv.id));
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={user?.fullName || user?.username} color={user?.avatarColor} size={56} />
          <div>
            <div className="label-mono">Dashboard</div>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{user?.fullName || user?.username}</h1>
            {progress ? <div className="mt-1 text-sm text-white/55">{progress.title} · Level {progress.level}</div> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/topics"><Button>New debate</Button></Link>
          <Link to="/practice"><Button variant="ghost">Practice</Button></Link>
        </div>
      </div>

      {invites.length ? (
        <Reveal className="mb-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.07] p-5">
          <div className="label-mono !text-ember-300">Invitations</div>
          <div className="mt-3 space-y-2">
            {invites.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink/40 px-4 py-3">
                <div className="text-sm">
                  <b>{inv.from}</b> invited you to debate <span className="text-white/70">“{inv.topicTitle}”</span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => acceptInvite(inv)}>Join</Button>
                  <Button size="sm" variant="ghost" onClick={() => declineInvite(inv.id).then(() => setInvites((xs) => xs.filter((x) => x.id !== inv.id)))}>Decline</Button>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      ) : null}

      {/* Top row: level, streak, elo, readiness */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Reveal className={`${card} flex items-center gap-5`}>
          <Ring value={progress?.progress ?? 0} size={104}>
            <div>
              <div className="font-display text-3xl font-semibold leading-none">{progress?.level ?? 1}</div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-white/45">level</div>
            </div>
          </Ring>
          <div>
            <div className="label-mono">Experience</div>
            <div className="mt-2 font-display text-2xl"><RollingNumber value={progress?.xp ?? 0} /> <span className="text-sm text-white/40">XP</span></div>
            <div className="mt-1 text-xs text-white/50">{progress ? `${progress.nextLevelAt - progress.xp} XP to level ${progress.level + 1}` : '…'}</div>
          </div>
        </Reveal>
        <Reveal delay={0.05} className={card}>
          <Stat label="Daily streak" hint={`Best ${progress?.streak?.best ?? 0} days`}>
            <RollingNumber value={progress?.streak?.current ?? 0} /> <span className="text-base text-white/40">days</span>
          </Stat>
        </Reveal>
        <Reveal delay={0.1} className={card}>
          <Stat label="Live rating" hint={progress ? `${progress.league.name} league · ${progress.stats?.hvhDebates ?? 0} live debates` : ''}>
            <RollingNumber value={progress?.elo ?? 1200} />
          </Stat>
        </Reveal>
        <Reveal delay={0.15} className="relative overflow-hidden rounded-3xl bg-stone-100 p-6 text-ink grain">
          <div className="label-mono !text-ink/55">Career readiness</div>
          <div className="mt-2 font-display text-5xl font-semibold leading-none">
            <RollingNumber value={career?.score ?? 0} />
          </div>
          <div className="mt-1 text-sm text-ink/60">{career?.band || '…'}</div>
          <Link to="/practice" className="mt-3 inline-block text-xs font-semibold underline underline-offset-4">Improve it →</Link>
        </Reveal>
      </div>

      {/* Middle row: DNA radar, trend, badges */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <Reveal className={`${card} lg:col-span-5`}>
          <div className="flex items-baseline justify-between">
            <div className="label-mono">Debate DNA</div>
            {dna?.style ? <Pill tone="amber">{dna.style}</Pill> : null}
          </div>
          {dna?.averages ? (
            <>
              <div className="mx-auto mt-2 h-64 max-w-sm">
                <Radar
                  data={{
                    labels: CRIT.map(([, l]) => l),
                    datasets: [{ data: CRIT.map(([k]) => dna.averages[k] ?? 0), backgroundColor: 'rgba(232,160,106,0.22)', borderColor: AMBER, pointBackgroundColor: AMBER, borderWidth: 2 }],
                  }}
                  options={{
                    plugins: { legend: { display: false } },
                    scales: { r: { min: 0, max: 10, ticks: { display: false, stepSize: 2 }, grid: { color: GRID }, angleLines: { color: GRID }, pointLabels: { color: TICK, font: { family: 'JetBrains Mono', size: 10 } } } },
                    maintainAspectRatio: false,
                  }}
                />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                <div><div className="label-mono">Strongest</div><div className="mt-1">{CRIT.find(([k]) => k === dna.strongest)?.[1]}</div></div>
                <div><div className="label-mono">Work on</div><div className="mt-1">{CRIT.find(([k]) => k === dna.weakest)?.[1]}</div></div>
              </div>
              <div className="mt-4 space-y-2">
                {dna.traits.map((t) => (
                  <Meter key={t.key} label={t.label} value={t.value} max={Math.max(3, ...dna.traits.map((x) => x.value))} suffix=" /turn" color="bg-sage-400" />
                ))}
              </div>
            </>
          ) : (
            <div className="mt-4"><EmptyState title="No DNA yet">Finish a debate to see your argument style.</EmptyState></div>
          )}
        </Reveal>

        <Reveal delay={0.05} className={`${card} lg:col-span-4`}>
          <div className="label-mono">Score trend · vs AI</div>
          {trend.length >= 2 ? (
            <div className="mt-4 h-56">
              <Line
                data={{
                  labels: trend.map((_, i) => i + 1),
                  datasets: [{ data: trend.map((d) => d.score.overall), borderColor: AMBER, backgroundColor: 'rgba(232,160,106,0.12)', fill: true, tension: 0.35, pointRadius: 3 }],
                }}
                options={{
                  plugins: { legend: { display: false } },
                  scales: { y: { min: 0, max: 10, grid: { color: GRID }, ticks: { color: TICK } }, x: { grid: { display: false }, ticks: { color: TICK } } },
                  maintainAspectRatio: false,
                }}
              />
            </div>
          ) : (
            <div className="mt-4"><EmptyState title="Not enough data">Your trend appears after two debates.</EmptyState></div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-4">
            <Stat label="Debates">{(progress?.stats?.aiDebates ?? 0) + (progress?.stats?.hvhDebates ?? 0)}</Stat>
            <Stat label="Wins">{(progress?.stats?.aiWins ?? 0) + (progress?.stats?.hvhWins ?? 0)}</Stat>
            <Stat label="Best">{(progress?.stats?.bestOverall ?? 0).toFixed(1)}</Stat>
          </div>
        </Reveal>

        <Reveal delay={0.1} className={`${card} lg:col-span-3`}>
          <div className="flex items-baseline justify-between">
            <div className="label-mono">Badges</div>
            <span className="font-mono text-xs text-white/45">{progress?.badges?.length ?? 0}/{progress?.allBadges?.length ?? 10}</span>
          </div>
          <div className="mt-4">{progress ? <Badges list={progress.allBadges} /> : null}</div>
          {progress?.badges?.length ? (
            <div className="mt-4 text-xs text-white/55">Latest: {progress.badges[progress.badges.length - 1].icon} {progress.badges[progress.badges.length - 1].name}</div>
          ) : null}
        </Reveal>
      </div>

      {/* Assessments + today's plan */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <Reveal className={`${card} lg:col-span-7`}>
          <div className="flex items-baseline justify-between">
            <div className="label-mono">Placement prep</div>
            <Link to="/practice" className="text-sm text-ember-300">Practice zone →</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Mock exams" hint={career?.examPassRate !== null && career?.examPassRate !== undefined ? `${career.examPassRate}% passed` : 'none yet'}>{career?.examsTaken ?? 0}</Stat>
            <Stat label="Exam average" hint="score after negative marking">{analytics?.averageExamPercent ?? '—'}{analytics?.averageExamPercent !== null && analytics?.averageExamPercent !== undefined ? '%' : ''}</Stat>
            <Stat label="Interviews" hint={analytics?.interviews?.average ? `avg ${analytics.interviews.average}/10` : 'none yet'}>{analytics?.interviews?.count ?? 0}</Stat>
            <Stat label="Coding" hint={career?.coding ? `of ${career.coding.totalProblems} problems` : ''}>{career?.coding?.solved ?? 0}</Stat>
          </div>
          {career?.aptitudeByCategory && Object.keys(career.aptitudeByCategory).length ? (
            <div className="mt-5 grid gap-x-6 gap-y-2 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
              {Object.entries(career.aptitudeByCategory).map(([k, v]) => (
                <Meter key={k} label={k.replace('_', ' ')} value={v.accuracy} max={100} suffix="%" color={v.accuracy >= 70 ? 'bg-sage-400' : 'bg-ember-400'} />
              ))}
            </div>
          ) : (
            <div className="mt-5 border-t border-white/[0.06] pt-4 text-sm text-white/55">Do the <Link to="/practice/aptitude" className="text-ember-300 underline">daily challenge</Link> to see your accuracy by section.</div>
          )}
          {analytics?.weakest?.length ? <div className="mt-4 text-xs text-white/55">Weakest: {analytics.weakest.map((w) => `${w.topic} (${w.accuracy}%)`).join(' · ')}</div> : null}
        </Reveal>
        <Reveal delay={0.05} className={`${card} lg:col-span-5`}>
          <div className="flex items-baseline justify-between">
            <div className="label-mono">Today’s plan</div>
            <Link to="/practice/plan" className="text-sm text-ember-300">{plan ? `${plan.progress.percent}% done →` : 'Build one →'}</Link>
          </div>
          {plan?.today ? (
            <div className="mt-4 space-y-2">
              {plan.today.tasks.map((t, j) => (
                <TaskRow key={j} task={t} onToggle={(v) => setPlanTask(plan.todayIndex, j, v).then(setPlan).catch(() => {})} />
              ))}
            </div>
          ) : (
            <div className="mt-4"><EmptyState title={plan ? 'Nothing scheduled today' : 'No study plan yet'} action={<Link to="/practice/plan"><Button size="sm">{plan ? 'Open plan' : 'Build my plan'}</Button></Link>}>{plan ? 'Your plan has finished or starts later.' : 'Get a day-by-day schedule built from your weakest topics.'}</EmptyState></div>
          )}
        </Reveal>
      </div>

      {/* History */}
      <Reveal className={`${card} mt-4`}>
        <div className="flex items-baseline justify-between">
          <div className="label-mono">Recent debates</div>
          <Link to="/topics" className="text-sm text-ember-300">Start another →</Link>
        </div>
        {history.length ? (
          <div className="mt-3 divide-y divide-white/[0.06]">
            {history.map((h) => (
              <Link key={h.key} to={h.to} className="flex flex-wrap items-center gap-3 py-3 text-sm hover:bg-white/[0.02]">
                <span className="w-16 font-mono text-[11px] text-white/40">{h.when ? new Date(h.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—'}</span>
                <span className="min-w-0 flex-1 truncate">{h.title}</span>
                <span className="text-white/50">{h.kind}</span>
                <Pill tone={h.result === 'Won' ? 'sage' : h.result === 'Lost' ? 'ember' : 'neutral'}>{h.result}</Pill>
                <span className="w-10 text-right font-display">{typeof h.score === 'number' ? h.score.toFixed(1) : '—'}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-4"><EmptyState title="No debates yet" action={<Link to="/topics"><Button>Pick a motion</Button></Link>}>Your results will appear here.</EmptyState></div>
        )}
      </Reveal>
    </div>
  );
}
