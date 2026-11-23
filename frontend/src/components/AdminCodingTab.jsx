import React, { useCallback, useEffect, useState } from 'react';
import { adminList, adminCreate, adminUpdate, adminDelete } from '../api/practice';
import { Button } from './Button.jsx';
import { Input } from './Input.jsx';
import { TextArea } from './TextArea.jsx';
import { Pill } from './Bits.jsx';
import { Spinner } from './Spinner.jsx';

const field = 'w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white focus-ring';
const sel = `${field} [&>option]:bg-ink`;
const mono = `${field} font-mono text-xs`;
const errText = (e) => {
  const fe = e?.data?.details?.fieldErrors;
  const first = fe && Object.entries(fe).find(([, v]) => v?.length);
  return first ? `${first[0]}: ${first[1][0]}` : e?.data?.details?.formErrors?.[0] || e?.message || 'Something went wrong';
};
const STARTER_LANGS = [['javascript', 'JavaScript'], ['python', 'Python 3'], ['c', 'C'], ['cpp', 'C++'], ['java', 'Java (class Main)']];
const blank = () => ({
  slug: '',
  title: '',
  difficulty: 'easy',
  topic: '',
  statement: '',
  inputFormat: '',
  outputFormat: '',
  starter: { javascript: '', python: '', c: '', cpp: '', java: '' },
  tests: [{ input: '', expected: '', hidden: false }],
  timeLimitMs: 2000,
  xp: 30,
  active: true,
});

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label-mono">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export function AdminCodingTab({ flash }) {
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => adminList('coding').then((r) => setList(r.problems)).catch((e) => flash(errText(e), false)), [flash]);
  useEffect(() => {
    load();
  }, [load]);
  const set = (k, v) => setEditing((x) => ({ ...x, [k]: v }));
  const setTest = (i, k, v) => setEditing((x) => ({ ...x, tests: x.tests.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }));

  async function save(e) {
    e.preventDefault();
    const { _id, submissions, solvers, acceptance, createdAt, updatedAt, __v, ...body } = editing;
    body.tests = body.tests.map(({ input, expected, hidden }) => ({ input, expected, hidden: Boolean(hidden) }));
    body.starter = Object.fromEntries(STARTER_LANGS.map(([k]) => [k, body.starter?.[k] || '']));
    try {
      if (_id) await adminUpdate('coding', _id, body);
      else await adminCreate('coding', body);
      flash('Problem saved.');
      setEditing(null);
      load();
    } catch (err) {
      flash(errText(err), false);
    }
  }
  async function remove(p) {
    try {
      const r = await adminDelete('coding', p._id);
      flash(r.deactivated ? 'Problem has submissions, so it was hidden.' : 'Problem deleted.');
      load();
    } catch (err) {
      flash(errText(err), false);
    }
  }

  return (
    <div className="space-y-4">
      <Button onClick={() => setEditing(blank())}>+ New problem</Button>
      {editing ? (
        <form onSubmit={save} className="space-y-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.04] p-5">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Slug (URL)"><Input value={editing.slug} onChange={(e) => set('slug', e.target.value)} placeholder="two-sum" /></Field>
            <Field label="Title"><Input value={editing.title} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Topic"><Input value={editing.topic} onChange={(e) => set('topic', e.target.value)} placeholder="arrays" /></Field>
            <Field label="Difficulty">
              <select className={sel} value={editing.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                {['easy', 'medium', 'hard'].map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Statement"><TextArea className="h-28" value={editing.statement} onChange={(e) => set('statement', e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Input format"><Input value={editing.inputFormat} onChange={(e) => set('inputFormat', e.target.value)} /></Field>
            <Field label="Output format"><Input value={editing.outputFormat} onChange={(e) => set('outputFormat', e.target.value)} /></Field>
          </div>
          <div>
            <span className="label-mono">Starter code (leave empty to use the default template)</span>
            <div className="mt-1.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STARTER_LANGS.map(([k, l]) => (
                <Field key={k} label={l}>
                  <textarea className={`${mono} h-32`} spellCheck={false} value={editing.starter?.[k] || ''} onChange={(e) => set('starter', { ...editing.starter, [k]: e.target.value })} />
                </Field>
              ))}
            </div>
          </div>
          <div>
            <span className="label-mono">Tests: stdin and expected stdout. At least one must be a visible sample.</span>
            <div className="mt-2 space-y-2">
              {editing.tests.map((t, i) => (
                <div key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                  <textarea aria-label={`Test ${i + 1} input`} className={`${mono} h-16`} spellCheck={false} value={t.input} onChange={(e) => setTest(i, 'input', e.target.value)} placeholder="input" />
                  <textarea aria-label={`Test ${i + 1} expected output`} className={`${mono} h-16`} spellCheck={false} value={t.expected} onChange={(e) => setTest(i, 'expected', e.target.value)} placeholder="expected output" />
                  <label className="flex items-center gap-1.5 pt-2 text-xs">
                    <input type="checkbox" className="accent-[#E8A06A]" checked={Boolean(t.hidden)} onChange={(e) => setTest(i, 'hidden', e.target.checked)} /> Hidden
                  </label>
                  <button type="button" aria-label="Remove test" className="px-2 pt-2 text-white/40 hover:text-white disabled:opacity-30" disabled={editing.tests.length <= 1} onClick={() => set('tests', editing.tests.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              {editing.tests.length < 30 ? (
                <button type="button" className="text-sm text-ember-300" onClick={() => set('tests', [...editing.tests, { input: '', expected: '', hidden: true }])}>+ Add test</button>
              ) : null}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Time limit (ms per test)"><input type="number" className={field} min={500} max={10000} step={100} value={editing.timeLimitMs} onChange={(e) => set('timeLimitMs', Number(e.target.value))} /></Field>
            <Field label="XP on first solve"><input type="number" className={field} min={0} max={200} value={editing.xp} onChange={(e) => set('xp', Number(e.target.value))} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" className="accent-[#E8A06A]" checked={editing.active} onChange={(e) => set('active', e.target.checked)} /> Visible to students
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit">Save problem</Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </form>
      ) : null}
      {!list ? (
        <Spinner />
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
          {list.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {p.title} <span className="font-mono text-xs text-white/40">{p.slug}</span> {!p.active ? <Pill tone="ember">Hidden</Pill> : null}
                </div>
                <div className="text-xs capitalize text-white/50">
                  {p.difficulty} · {p.topic} · {p.tests.length} tests ({p.tests.filter((t) => t.hidden).length} hidden) · +{p.xp} XP
                </div>
              </div>
              <span className="text-sm text-white/55">
                {p.submissions} submissions · {p.solvers} solved{p.acceptance !== null ? ` · ${p.acceptance}% accepted` : ''}
              </span>
              <Button size="sm" variant="ghost" onClick={() => setEditing(JSON.parse(JSON.stringify(p)))}>Edit</Button>
              <Button size="sm" variant="danger" onClick={() => remove(p)}>Delete</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
