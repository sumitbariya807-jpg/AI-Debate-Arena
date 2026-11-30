import React, { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { Link } from 'react-router-dom';
import { updateProfile, fetchProgress, fetchCareer, fetchAnalytics } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { Avatar, AVATAR_COLORS, Pill, Stat, Meter } from '../components/Bits.jsx';
import { AccountSettings } from '../components/AccountSettings.jsx';

export function Profile() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({ fullName: '', bio: '', avatarColor: 'amber', targetRole: '' });
  const [progress, setProgress] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [career, setCareer] = useState(null);
  const [analytics, setAnalytics] = useState(null);

  useEffect(() => {
    if (user) setForm({ fullName: user.fullName || '', bio: user.bio || '', avatarColor: user.avatarColor || 'amber', targetRole: user.targetRole || '' });
  }, [user]);
  useEffect(() => {
    fetchProgress().then(setProgress).catch(() => {});
    fetchCareer().then(setCareer).catch(() => {});
    fetchAnalytics().then(setAnalytics).catch(() => {});
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target ? e.target.value : e }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await updateProfile(form);
      await refreshUser?.();
      setMsg({ ok: true, text: 'Profile saved.' });
    } catch (err) {
      setMsg({ ok: false, text: err?.message || 'Could not save' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Profile" title={user?.username || 'Profile'} subtitle="How you appear on leaderboards, in rooms and to the career-readiness coach." />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4 rounded-3xl border border-white/[0.08] p-6 text-center">
          <Avatar name={form.fullName || user?.username} color={form.avatarColor} size={96} className="mx-auto" />
          <div className="mt-4 font-display text-xl">{form.fullName || user?.username}</div>
          <div className="text-sm text-white/50">@{user?.username}</div>
          {progress ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Pill tone="amber">Level {progress.level} · {progress.title}</Pill>
              <Pill>{progress.league.name} · {progress.elo}</Pill>
            </div>
          ) : null}
          {form.bio ? <p className="mt-4 text-sm text-white/65">{form.bio}</p> : null}
          {progress?.badges?.length ? (
            <div className="mt-5 flex flex-wrap justify-center gap-1.5 text-2xl" aria-label="Badges">
              {progress.badges.map((b) => (
                <span key={b.key} title={b.name}>{b.icon}</span>
              ))}
            </div>
          ) : null}
        </div>

        <form onSubmit={save} className="lg:col-span-8 space-y-5 rounded-3xl border border-white/[0.08] p-6">
          <div>
            <div className="label-mono">Avatar colour</div>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Avatar colour">
              {AVATAR_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={form.avatarColor === c} aria-label={c} onClick={() => set('avatarColor')(c)} className={`rounded-full p-0.5 transition ${form.avatarColor === c ? 'ring-2 ring-ember-400' : 'ring-1 ring-white/10'}`}>
                  <Avatar name={form.fullName || user?.username} color={c} size={38} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="pf-name" className="label-mono">Full name</label>
            <Input id="pf-name" className="mt-2" maxLength={80} value={form.fullName} onChange={set('fullName')} />
          </div>
          <div>
            <label htmlFor="pf-role" className="label-mono">Target role</label>
            <Input id="pf-role" className="mt-2" maxLength={60} value={form.targetRole} onChange={set('targetRole')} placeholder="e.g. Data Analyst" />
          </div>
          <div>
            <label htmlFor="pf-bio" className="label-mono flex justify-between"><span>Bio</span><span>{form.bio.length}/280</span></label>
            <TextArea id="pf-bio" className="mt-2 h-24" maxLength={280} value={form.bio} onChange={set('bio')} placeholder="A line about you" />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
            {msg ? <span className={`text-sm ${msg.ok ? 'text-sage-300' : 'text-ember-300'}`}>{msg.text}</span> : null}
          </div>
          <div className="border-t border-white/[0.06] pt-4 text-xs text-white/40">Email: {user?.email} · Joined {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</div>
        </form>
      </div>

      <div className="mt-4 rounded-3xl border border-white/[0.08] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="label-mono">Placement prep record</div>
          {career ? <span className="text-sm text-white/55">Career readiness <span className="font-display text-white">{career.score}</span> · {career.band}</span> : null}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Practice sets">{progress?.stats?.quizzes ?? 0}</Stat>
          <Stat label="Daily challenges">{progress?.stats?.dailyChallenges ?? 0}</Stat>
          <Stat label="Mock exams" hint={career?.examPassRate != null ? `${career.examPassRate}% passed` : ''}>{career?.examsTaken ?? 0}</Stat>
          <Stat label="Exam average">{analytics?.averageExamPercent != null ? `${analytics.averageExamPercent}%` : '—'}</Stat>
          <Stat label="Interviews" hint={analytics?.interviews?.average ? `avg ${analytics.interviews.average}/10` : ''}>{analytics?.interviews?.count ?? progress?.stats?.interviews ?? 0}</Stat>
          <Stat label="Coding solved" hint={career?.coding ? `of ${career.coding.totalProblems}` : ''}>{career?.coding?.solved ?? progress?.stats?.codingSolved ?? 0}</Stat>
        </div>
        {career?.parts ? (
          <div className="mt-5 grid gap-x-8 gap-y-2 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
            {career.parts.map((p) => <Meter key={p.key} label={p.label} value={p.value ?? 0} max={100} suffix={p.value == null ? ' (no data)' : '%'} color="bg-ember-400" />)}
          </div>
        ) : null}
        {career?.aptitudeByCategory && Object.keys(career.aptitudeByCategory).length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {Object.entries(career.aptitudeByCategory).map(([k, v]) => <Pill key={k} tone={v.accuracy >= 70 ? 'sage' : 'amber'} className="capitalize">{k.replace('_', ' ')} · {v.accuracy}%</Pill>)}
          </div>
        ) : null}
        <div className="mt-4 text-sm"><Link to="/practice/plan" className="text-ember-300">Open my study plan →</Link></div>
      </div>

      <div className="mt-4"><AccountSettings /></div>
    </div>
  );
}
