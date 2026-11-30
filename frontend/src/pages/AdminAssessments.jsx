import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminList, adminCreate, adminUpdate, adminDelete } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { Pill, EmptyState } from '../components/Bits.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { AdminCodingTab } from '../components/AdminCodingTab.jsx';
import { ImportQuestions } from '../components/ImportQuestions.jsx';

const TABS = [
  ['questions', 'Question bank'],
  ['categories', 'Categories'],
  ['exams', 'Mock exams'],
  ['templates', 'Interview templates'],
  ['coding', 'Coding problems'],
  ['results', 'Results'],
];
const field = 'w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white focus-ring';
const sel = `${field} [&>option]:bg-ink`;
const errText = (e) => {
  const fe = e?.data?.details?.fieldErrors;
  const first = fe && Object.entries(fe).find(([, v]) => v?.length);
  return first ? `${first[0]}: ${first[1][0]}` : e?.data?.details?.formErrors?.[0] || e?.message || 'Something went wrong';
};

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label-mono">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

// ------------------------------------------------------------------ questions
const blankQ = { category: '', topic: '', difficulty: 'medium', text: '', passage: '', options: ['', '', '', ''], answer: 0, explanation: '', active: true };

function QuestionForm({ initial, categories, onSave, onCancel }) {
  const [q, setQ] = useState({ ...blankQ, category: categories[0]?.key || '', ...initial, options: initial?.options ? [...initial.options] : [...blankQ.options] });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setQ((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const options = q.options.map((o) => o.trim()).filter(Boolean);
      await onSave({ category: q.category, topic: q.topic, difficulty: q.difficulty, text: q.text, passage: q.passage, options, answer: Number(q.answer), explanation: q.explanation, active: q.active });
    } catch (e2) {
      setErr(errText(e2));
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.04] p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Category">
          <select className={sel} value={q.category} onChange={set('category')}>{categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select>
        </Field>
        <Field label="Topic"><Input value={q.topic} onChange={set('topic')} placeholder="e.g. percentages" maxLength={60} /></Field>
        <Field label="Difficulty">
          <select className={sel} value={q.difficulty} onChange={set('difficulty')}>{['easy', 'medium', 'hard'].map((d) => <option key={d}>{d}</option>)}</select>
        </Field>
      </div>
      <Field label="Question"><TextArea className="h-20" value={q.text} onChange={set('text')} maxLength={1000} /></Field>
      <Field label="Data / passage (optional, for data interpretation)"><TextArea className="h-16" value={q.passage} onChange={set('passage')} maxLength={2000} /></Field>
      <div>
        <span className="label-mono">Options — select the correct one</span>
        <div className="mt-1.5 space-y-2">
          {q.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" name="answer" aria-label={`Option ${i + 1} is correct`} checked={Number(q.answer) === i} onChange={() => setQ((x) => ({ ...x, answer: i }))} className="h-4 w-4 accent-[#E8A06A]" />
              <Input value={o} maxLength={300} onChange={(e) => setQ((x) => ({ ...x, options: x.options.map((v, k) => (k === i ? e.target.value : v)) }))} placeholder={`Option ${String.fromCharCode(65 + i)}`} />
              {q.options.length > 2 ? (
                <button type="button" aria-label="Remove option" className="px-2 text-white/40 hover:text-white" onClick={() => setQ((x) => ({ ...x, options: x.options.filter((_, k) => k !== i), answer: Math.min(Number(x.answer), x.options.length - 2) }))}>✕</button>
              ) : null}
            </div>
          ))}
          {q.options.length < 6 ? <button type="button" className="text-sm text-ember-300" onClick={() => setQ((x) => ({ ...x, options: [...x.options, ''] }))}>+ Add option</button> : null}
        </div>
      </div>
      <Field label="Explanation"><TextArea className="h-16" value={q.explanation} onChange={set('explanation')} maxLength={1000} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={q.active} onChange={(e) => setQ((x) => ({ ...x, active: e.target.checked }))} className="accent-[#E8A06A]" /> Active (used in practice and exams)</label>
      {err ? <div className="text-sm text-ember-300">{err}</div> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save question'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function QuestionsTab({ categories, flash }) {
  const [filters, setFilters] = useState({ q: '', category: '', difficulty: '', page: 1 });
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | question
  const [importing, setImporting] = useState(false);
  const load = useCallback(() => adminList('questions', { ...filters, limit: 15 }).then(setData).catch((e) => flash(errText(e), false)), [filters, flash]);
  useEffect(() => {
    load();
  }, [load]);

  async function save(body) {
    if (editing === 'new') await adminCreate('questions', body);
    else await adminUpdate('questions', editing._id, body);
    flash('Question saved.');
    setEditing(null);
    load();
  }
  async function remove(q) {
    if (!window.confirm('Delete this question? If it was used in past attempts it will be deactivated instead.')) return;
    const r = await adminDelete('questions', q._id).catch((e) => flash(errText(e), false));
    if (r) flash(r.deactivated ? 'Question was used in attempts, so it was deactivated.' : 'Question deleted.');
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1"><Input value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))} placeholder="Search question text or topic…" /></div>
        <select className={`${sel} w-auto`} value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
        </select>
        <select className={`${sel} w-auto`} value={filters.difficulty} onChange={(e) => setFilters((f) => ({ ...f, difficulty: e.target.value, page: 1 }))} aria-label="Difficulty">
          <option value="">Any difficulty</option>
          {['easy', 'medium', 'hard'].map((d) => <option key={d}>{d}</option>)}
        </select>
        <Button variant="ghost" onClick={() => setImporting((v) => !v)}>Import CSV</Button>
        <Button onClick={() => setEditing('new')}>+ New question</Button>
      </div>
      {importing ? <ImportQuestions onClose={() => setImporting(false)} onDone={(m) => { flash(m); load(); }} /> : null}
      {editing ? <QuestionForm key={editing === 'new' ? 'new' : editing._id} initial={editing === 'new' ? null : editing} categories={categories} onSave={save} onCancel={() => setEditing(null)} /> : null}
      {!data ? <Spinner /> : data.questions.length ? (
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
          {data.questions.map((q) => (
            <div key={q._id} className="flex flex-wrap items-start gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm">{q.text}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Pill className="capitalize">{q.category.replace('_', ' ')}</Pill>
                  <Pill className="capitalize">{q.topic}</Pill>
                  <Pill className="capitalize">{q.difficulty}</Pill>
                  {!q.active ? <Pill tone="ember">Inactive</Pill> : null}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setEditing(q)}>Edit</Button>
                <Button size="sm" variant="danger" onClick={() => remove(q)}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      ) : <EmptyState title="No questions match" />}
      {data ? (
        <div className="flex items-center justify-between text-sm text-white/55">
          <span>{data.total} questions</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>Previous</Button>
            <span className="self-center">Page {data.page} / {data.pages}</span>
            <Button size="sm" variant="ghost" disabled={filters.page >= data.pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}>Next</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ categories
function CategoriesTab({ categories, reload, flash }) {
  const [form, setForm] = useState({ key: '', name: '', description: '' });
  async function create(e) {
    e.preventDefault();
    try {
      await adminCreate('categories', form);
      setForm({ key: '', name: '', description: '' });
      flash('Category added.');
      reload();
    } catch (err) {
      flash(errText(err), false);
    }
  }
  return (
    <div className="space-y-4">
      <form onSubmit={create} className="grid gap-3 rounded-3xl border border-white/[0.08] p-5 sm:grid-cols-4">
        <Field label="Key"><Input value={form.key} onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))} placeholder="general_knowledge" /></Field>
        <Field label="Name"><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="General knowledge" /></Field>
        <Field label="Description"><Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></Field>
        <div className="self-end"><Button type="submit" className="w-full">Add category</Button></div>
      </form>
      <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
        {categories.map((c) => (
          <div key={c._id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{c.name} <span className="font-mono text-xs text-white/40">{c.key}</span></div>
              <div className="text-xs text-white/50">{c.description}</div>
            </div>
            <span className="text-sm text-white/55">{c.questionCount} questions</span>
            <Button size="sm" variant="ghost" onClick={() => adminUpdate('categories', c._id, { active: !c.active }).then(reload).catch((e) => flash(errText(e), false))}>{c.active ? 'Deactivate' : 'Activate'}</Button>
            <Button size="sm" variant="danger" onClick={() => adminDelete('categories', c._id).then(() => { flash('Category deleted.'); reload(); }).catch((e) => flash(errText(e), false))}>Delete</Button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ exams
const blankExam = { title: '', description: '', categories: [], difficulty: 'mixed', questionCount: 20, durationMin: 20, marksPerCorrect: 1, negativeMark: 0.25, passPercent: 50, shuffleOptions: true, requireFullscreen: false, maxTabSwitches: 0, active: true };

function ExamsTab({ categories, flash }) {
  const [exams, setExams] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => adminList('exams').then((r) => setExams(r.exams)).catch((e) => flash(errText(e), false)), [flash]);
  useEffect(() => {
    load();
  }, [load]);
  const num = (k) => (e) => setEditing((x) => ({ ...x, [k]: Number(e.target.value) }));

  async function save(e) {
    e.preventDefault();
    const { _id, attempts, averagePercent, passRate, createdAt, updatedAt, __v, ...body } = editing;
    try {
      if (_id) await adminUpdate('exams', _id, body);
      else await adminCreate('exams', body);
      flash('Exam saved.');
      setEditing(null);
      load();
    } catch (err) {
      flash(errText(err), false);
    }
  }
  return (
    <div className="space-y-4">
      <Button onClick={() => setEditing({ ...blankExam })}>+ New exam</Button>
      {editing ? (
        <form onSubmit={save} className="space-y-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.04] p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title"><Input value={editing.title} onChange={(e) => setEditing((x) => ({ ...x, title: e.target.value }))} /></Field>
            <Field label="Description"><Input value={editing.description} onChange={(e) => setEditing((x) => ({ ...x, description: e.target.value }))} /></Field>
          </div>
          <div>
            <span className="label-mono">Sections (none = all)</span>
            <div className="mt-1.5 flex flex-wrap gap-3">
              {categories.map((c) => (
                <label key={c.key} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" className="accent-[#E8A06A]" checked={editing.categories.includes(c.key)} onChange={(e) => setEditing((x) => ({ ...x, categories: e.target.checked ? [...x.categories, c.key] : x.categories.filter((k) => k !== c.key) }))} />
                  {c.name}
                </label>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Difficulty"><select className={sel} value={editing.difficulty} onChange={(e) => setEditing((x) => ({ ...x, difficulty: e.target.value }))}>{['mixed', 'easy', 'medium', 'hard'].map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field label="Questions"><input type="number" className={field} min={5} max={100} value={editing.questionCount} onChange={num('questionCount')} /></Field>
            <Field label="Minutes"><input type="number" className={field} min={5} max={180} value={editing.durationMin} onChange={num('durationMin')} /></Field>
            <Field label="Marks / correct"><input type="number" step="0.25" className={field} min={0.25} max={10} value={editing.marksPerCorrect} onChange={num('marksPerCorrect')} /></Field>
            <Field label="Negative / wrong"><input type="number" step="0.05" className={field} min={0} max={5} value={editing.negativeMark} onChange={num('negativeMark')} /></Field>
            <Field label="Pass %"><input type="number" className={field} min={0} max={100} value={editing.passPercent} onChange={num('passPercent')} /></Field>
          </div>
          <fieldset className="rounded-2xl border border-white/10 p-4">
            <legend className="label-mono px-1">Integrity</legend>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#E8A06A]" checked={editing.shuffleOptions !== false} onChange={(e) => setEditing((x) => ({ ...x, shuffleOptions: e.target.checked }))} /> Shuffle options per student</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#E8A06A]" checked={Boolean(editing.requireFullscreen)} onChange={(e) => setEditing((x) => ({ ...x, requireFullscreen: e.target.checked }))} /> Require full screen</label>
              <label className="flex items-center gap-2">Auto-submit after <input type="number" min={0} max={20} className={`${field} w-20`} value={editing.maxTabSwitches || 0} onChange={(e) => setEditing((x) => ({ ...x, maxTabSwitches: Number(e.target.value) }))} /> tab switches (0 = never)</label>
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#E8A06A]" checked={editing.active} onChange={(e) => setEditing((x) => ({ ...x, active: e.target.checked }))} /> Visible to students</label>
          <div className="flex gap-2"><Button type="submit">Save exam</Button><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
          <div className="text-xs text-white/45">Changes apply to new attempts; exams already in progress keep their original rules.</div>
        </form>
      ) : null}
      {!exams ? <Spinner /> : (
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
          {exams.map((e) => (
            <div key={e._id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{e.title} {!e.active ? <Pill tone="ember">Hidden</Pill> : null}</div>
                <div className="text-xs text-white/50">{e.questionCount} Q · {e.durationMin} min · +{e.marksPerCorrect}/−{e.negativeMark} · pass {e.passPercent}% · {e.categories.length ? e.categories.join(', ') : 'all sections'}</div>
              </div>
              <span className="text-sm text-white/55">{e.attempts} attempts{e.averagePercent !== null ? ` · avg ${e.averagePercent}% · ${e.passRate}% pass` : ''}</span>
              <Button size="sm" variant="ghost" onClick={() => setEditing({ ...e })}>Edit</Button>
              <Button size="sm" variant="danger" onClick={() => adminDelete('exams', e._id).then((r) => { flash(r.deactivated ? 'Exam has attempts, so it was hidden.' : 'Exam deleted.'); load(); }).catch((er) => flash(errText(er), false))}>Delete</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ templates
function TemplatesTab({ flash }) {
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => adminList('templates').then((r) => setList(r.templates)).catch((e) => flash(errText(e), false)), [flash]);
  useEffect(() => {
    load();
  }, [load]);
  async function save(e) {
    e.preventDefault();
    const body = { role: editing.role, roleName: editing.roleName, category: editing.category, questions: editing.questionsText.split('\n').map((x) => x.trim()).filter(Boolean), active: editing.active };
    try {
      if (editing._id) await adminUpdate('templates', editing._id, body);
      else await adminCreate('templates', body);
      flash('Template saved.');
      setEditing(null);
      load();
    } catch (err) {
      flash(errText(err), false);
    }
  }
  return (
    <div className="space-y-4">
      <Button onClick={() => setEditing({ role: '', roleName: '', category: 'technical', questionsText: '', active: true })}>+ New template</Button>
      {editing ? (
        <form onSubmit={save} className="space-y-4 rounded-3xl border border-ember-400/30 bg-ember-400/[0.04] p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Role key"><Input value={editing.role} onChange={(e) => setEditing((x) => ({ ...x, role: e.target.value }))} placeholder="software" disabled={Boolean(editing._id)} /></Field>
            <Field label="Role name"><Input value={editing.roleName} onChange={(e) => setEditing((x) => ({ ...x, roleName: e.target.value }))} placeholder="Software Engineer" /></Field>
            <Field label="Type"><select className={sel} value={editing.category} onChange={(e) => setEditing((x) => ({ ...x, category: e.target.value }))}>{['technical', 'behavioural', 'hr', 'mixed'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <Field label="Questions (one per line, 3–30)"><TextArea className="h-48" value={editing.questionsText} onChange={(e) => setEditing((x) => ({ ...x, questionsText: e.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#E8A06A]" checked={editing.active} onChange={(e) => setEditing((x) => ({ ...x, active: e.target.checked }))} /> Active</label>
          <div className="flex gap-2"><Button type="submit">Save template</Button><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
        </form>
      ) : null}
      {!list ? <Spinner /> : (
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
          {list.map((t) => (
            <div key={t._id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t.roleName} <span className="capitalize text-white/50">· {t.category}</span> {!t.active ? <Pill tone="ember">Inactive</Pill> : null}</div>
                <div className="truncate text-xs text-white/50">{t.questions.length} questions · {t.questions[0]}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setEditing({ ...t, questionsText: t.questions.join('\n') })}>Edit</Button>
              <Button size="sm" variant="danger" onClick={() => window.confirm('Delete this template?') && adminDelete('templates', t._id).then(() => { flash('Template deleted.'); load(); })}>Delete</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ results
function ResultsTab({ flash }) {
  const [type, setType] = useState('exams');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    adminList('results', { type, page, limit: 20 }).then(setData).catch((e) => flash(errText(e), false));
  }, [type, page, flash]);
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['exams', 'interviews', 'practice', 'coding'].map((t) => (
          <button key={t} onClick={() => { setType(t); setPage(1); }} aria-pressed={type === t} className={`rounded-full px-4 py-2 text-sm capitalize ${type === t ? 'bg-stone-100 text-ink' : 'border border-white/12 text-white/70'}`}>{t}</button>
        ))}
      </div>
      {!data ? <Spinner /> : data.results.length ? (
        <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
          {data.results.map((r) => (
            <div key={r._id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <span className="w-24 font-mono text-[11px] text-white/40">{r.at ? new Date(r.at).toLocaleDateString() : '—'}</span>
              <span className="w-32 truncate font-semibold">{r.username || '(deleted)'}</span>
              <span className="min-w-0 flex-1 truncate capitalize text-white/70">{r.title}{r.category ? ` · ${r.category}` : ''}</span>
              {type === 'exams' && (r.integrity?.tabSwitches || r.integrity?.fullscreenExits) ? <Pill tone="ember" className="whitespace-nowrap">{r.integrity.endedEarly ? 'Ended early · ' : ''}{(r.integrity.tabSwitches || 0) + (r.integrity.fullscreenExits || 0)} switches</Pill> : null}
              {type === 'exams' ? <><Pill tone={r.result?.passed ? 'sage' : 'ember'}>{r.result?.passed ? 'Passed' : 'Not passed'}</Pill><span className="w-24 text-right font-display">{r.result?.percent}%</span></> : null}
              {type === 'interviews' ? <><Pill>{r.judgeSource === 'gemini' ? 'AI judged' : 'Heuristic'}</Pill><span className="w-24 text-right font-display">{r.scores?.overall ?? '—'}/10</span></> : null}
              {type === 'coding' ? <><Pill tone={r.status === 'accepted' ? 'sage' : 'ember'}>{String(r.status).replace('_', ' ')}</Pill><span className="w-24 text-right font-display">{r.passed}/{r.total}</span></> : null}
              {type === 'practice' ? <span className="w-24 text-right font-display">{r.status === 'expired' ? 'timed out' : `${r.correct}/${r.total}`}</span> : null}
            </div>
          ))}
        </div>
      ) : <EmptyState title="No results yet" />}
      {data ? (
        <div className="flex justify-end gap-2 text-sm">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="self-center text-white/55">Page {data.page} / {data.pages} · {data.total} total</span>
          <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      ) : null}
    </div>
  );
}

export function AdminAssessments() {
  const [tab, setTab] = useState('questions');
  const [categories, setCategories] = useState([]);
  const [msg, setMsg] = useState(null);
  const flash = useCallback((text, ok = true) => {
    setMsg({ text, ok });
    setTimeout(() => setMsg(null), 4000);
  }, []);
  const reloadCats = useCallback(() => adminList('categories').then((r) => setCategories(r.categories)).catch(() => {}), []);
  useEffect(() => {
    reloadCats();
  }, [reloadCats]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Admin" title={['Assessments.', 'Banks, exams, interviews.']} subtitle="Manage the question bank, categories, mock exam rules, interview templates and results." actions={<Link to="/admin"><Button variant="ghost">← Admin panel</Button></Link>} />
      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-medium transition ${tab === k ? 'bg-stone-100 text-ink' : 'border border-white/12 text-white/70 hover:bg-white/[0.06]'}`}>{l}</button>
        ))}
      </div>
      {msg ? <div className={`mb-4 rounded-2xl px-4 py-3 text-sm ${msg.ok ? 'bg-sage-400/15 text-sage-300' : 'bg-ember-600/15 text-ember-300'}`} role="status">{msg.text}</div> : null}
      {tab === 'questions' ? <QuestionsTab categories={categories} flash={flash} /> : null}
      {tab === 'categories' ? <CategoriesTab categories={categories} reload={reloadCats} flash={flash} /> : null}
      {tab === 'exams' ? <ExamsTab categories={categories} flash={flash} /> : null}
      {tab === 'templates' ? <TemplatesTab flash={flash} /> : null}
      {tab === 'coding' ? <AdminCodingTab flash={flash} /> : null}
      {tab === 'results' ? <ResultsTab flash={flash} /> : null}
    </div>
  );
}
