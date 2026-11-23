import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPlan, createPlan, setPlanTask, deletePlan } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Pill } from '../components/Bits.jsx';

const KIND = {
  daily: { icon: '🗓️', label: 'Daily' },
  aptitude: { icon: '🧮', label: 'Aptitude' },
  exam: { icon: '📝', label: 'Mock exam' },
  interview: { icon: '💼', label: 'Interview' },
  coding: { icon: '💻', label: 'Coding' },
  debate: { icon: '🎙️', label: 'Debate' },
};
const chip = (on) => `rounded-full border px-4 py-2 text-sm transition focus-ring ${on ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75 hover:bg-white/[0.06]'}`;
const fmt = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, o);

export function TaskRow({ task, onToggle, busy }) {
  const k = KIND[task.kind] || KIND.aptitude;
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${task.done ? 'bg-sage-400/[0.07]' : 'bg-white/[0.03]'}`}>
      <input
        type="checkbox"
        checked={task.done}
        disabled={busy}
        onChange={(e) => onToggle(e.target.checked)}
        aria-label={`Mark "${task.label}" as ${task.done ? 'not done' : 'done'}`}
        className="h-4 w-4 shrink-0 accent-[#8FB39A]"
      />
      <span aria-hidden className="text-base">{k.icon}</span>
      <Link to={task.to} className={`min-w-0 flex-1 text-sm hover:text-ember-300 ${task.done ? 'text-white/45 line-through' : ''}`}>{task.label}</Link>
      <span className="shrink-0 font-mono text-[11px] text-white/40">{task.minutes}m</span>
    </div>
  );
}

function Builder({ onCreate, busy, existing, onCancel }) {
  const [weeks, setWeeks] = useState(existing?.weeks || 2);
  const [minutes, setMinutes] = useState(existing?.minutesPerDay || 45);
  const [goal, setGoal] = useState(existing?.goal || '');
  return (
    <div className="rounded-3xl border border-white/[0.08] p-6">
      <div className="label-mono">How long until your placement round?</div>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Plan length">
        {[1, 2, 3, 4].map((w) => <button key={w} role="radio" aria-checked={weeks === w} onClick={() => setWeeks(w)} className={chip(weeks === w)}>{w} week{w > 1 ? 's' : ''}</button>)}
      </div>
      <div className="label-mono mt-6">Time per day</div>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Minutes per day">
        {[15, 30, 45, 60, 90].map((m) => <button key={m} role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)} className={chip(minutes === m)}>{m} min</button>)}
      </div>
      <div className="label-mono mt-6">Goal (optional)</div>
      <div className="mt-2 max-w-md"><Input value={goal} maxLength={120} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. TCS NQT on 12 December" /></div>
      <p className="mt-4 max-w-xl text-sm text-white/55">The plan is built from your results: your weakest topics come first, then sections you haven’t tried. Every day has the daily challenge, and each week ends with a full mock exam.</p>
      <div className="mt-5 flex gap-2">
        <Button size="lg" onClick={() => onCreate({ weeks, minutesPerDay: minutes, goal })} disabled={busy}>{busy ? 'Building…' : existing ? 'Rebuild plan' : 'Build my plan →'}</Button>
        {onCancel ? <Button size="lg" variant="ghost" onClick={onCancel}>Cancel</Button> : null}
      </div>
      {existing ? <div className="mt-3 text-xs text-ember-300">Rebuilding replaces your current plan and clears its ticks.</div> : null}
    </div>
  );
}

export function StudyPlan() {
  const [plan, setPlan] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [rebuild, setRebuild] = useState(false);
  const [week, setWeek] = useState(0);

  useEffect(() => {
    fetchPlan()
      .then((p) => {
        setPlan(p);
        if (p?.todayIndex >= 0) setWeek(Math.floor(p.todayIndex / 7));
      })
      .catch((e) => {
        setError(e?.message);
        setPlan(null);
      });
  }, []);

  async function create(body) {
    setBusy(true);
    setError(null);
    try {
      const p = await createPlan(body);
      setPlan(p);
      setWeek(0);
      setRebuild(false);
    } catch (e) {
      setError(e?.message || 'Could not build the plan');
    } finally {
      setBusy(false);
    }
  }
  async function toggle(d, t, done) {
    setPlan((p) => ({ ...p, days: p.days.map((day, i) => (i !== d ? day : { ...day, tasks: day.tasks.map((x, j) => (j === t ? { ...x, done } : x)) })) }));
    try {
      setPlan(await setPlanTask(d, t, done));
    } catch (e) {
      setError(e?.message || 'Could not save');
      fetchPlan().then(setPlan).catch(() => {});
    }
  }
  async function remove() {
    if (!window.confirm('Delete your study plan?')) return;
    await deletePlan().catch(() => {});
    setPlan(null);
  }

  if (plan === undefined) return <div className="flex justify-center py-24"><Spinner /></div>;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader
        kicker="Study plan"
        title={plan ? ['Your plan.', plan.goal || `${plan.weeks} week${plan.weeks > 1 ? 's' : ''} to ready.`] : ['A plan built', 'from your results.']}
        subtitle={plan ? `${fmt(plan.startDate, { day: 'numeric', month: 'short' })} – ${fmt(plan.endDate, { day: 'numeric', month: 'short' })} · ${plan.minutesPerDay} min a day` : 'Tell us how long you have. We schedule what to practise each day.'}
        actions={plan && !rebuild ? <><Button variant="ghost" onClick={() => setRebuild(true)}>Rebuild</Button><Button variant="danger" onClick={remove}>Delete</Button></> : null}
      />
      {error ? <div className="mb-4 text-sm text-ember-300">{error}</div> : null}
      {!plan || rebuild ? <Builder onCreate={create} busy={busy} existing={rebuild ? plan : null} onCancel={rebuild ? () => setRebuild(false) : null} /> : null}

      {plan && !rebuild ? (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-3xl bg-stone-100 p-6 text-ink lg:col-span-4">
              <div className="label-mono !text-ink/55">Progress</div>
              <div className="mt-2 font-display text-5xl font-semibold leading-none">{plan.progress.percent}%</div>
              <div className="mt-1 text-sm text-ink/60">{plan.progress.done} of {plan.progress.total} tasks done</div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink/10"><div className="h-full rounded-full bg-ember-600 transition-all" style={{ width: `${plan.progress.percent}%` }} /></div>
              {plan.focusTopics?.length ? (
                <>
                  <div className="label-mono mt-5 !text-ink/55">Focus areas</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {plan.focusTopics.slice(0, 5).map((f, i) => (
                      <span key={i} className="rounded-full bg-ink/10 px-2.5 py-1 text-xs capitalize">{f.topic || f.category.replace('_', ' ')}{typeof f.accuracy === 'number' ? ` · ${f.accuracy}%` : ''}</span>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            <div className="rounded-3xl border border-white/[0.08] p-6 lg:col-span-8">
              <div className="flex items-baseline justify-between">
                <div className="label-mono">{plan.today ? `Today · ${fmt(plan.today.date)}` : plan.finished ? 'Plan finished' : 'Not started yet'}</div>
                {plan.today ? <Pill tone="amber" className="capitalize">{plan.today.focus}</Pill> : null}
              </div>
              {plan.today ? (
                <div className="mt-4 space-y-2">
                  {plan.today.tasks.map((t, j) => <TaskRow key={j} task={t} onToggle={(v) => toggle(plan.todayIndex, j, v)} />)}
                </div>
              ) : (
                <p className="mt-4 text-sm text-white/60">{plan.finished ? 'Nice work. Rebuild the plan to get a fresh one based on your latest results.' : 'Your plan starts soon.'}</p>
              )}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="label-mono mr-2">Week</span>
            {Array.from({ length: plan.weeks }, (_, w) => <button key={w} onClick={() => setWeek(w)} aria-pressed={week === w} className={chip(week === w)}>{w + 1}</button>)}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {plan.days.slice(week * 7, week * 7 + 7).map((d, i) => {
              const idx = week * 7 + i;
              const isToday = idx === plan.todayIndex;
              const allDone = d.tasks.every((t) => t.done);
              return (
                <div key={d.date} className={`rounded-3xl border p-4 ${isToday ? 'border-ember-400/60 bg-ember-400/[0.05]' : 'border-white/[0.08]'}`}>
                  <div className="mb-3 flex items-baseline justify-between">
                    <span className="font-semibold">{fmt(d.date)}{isToday ? <span className="ml-2 text-xs text-ember-300">today</span> : null}</span>
                    <span className="text-xs capitalize text-white/50">{allDone ? '✓ done' : d.focus}</span>
                  </div>
                  <div className="space-y-1.5">{d.tasks.map((t, j) => <TaskRow key={j} task={t} onToggle={(v) => toggle(idx, j, v)} />)}</div>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
