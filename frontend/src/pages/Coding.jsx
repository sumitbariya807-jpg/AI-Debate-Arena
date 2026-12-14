import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Proctored } from '../components/Proctored.jsx';
import { Link, useParams } from 'react-router-dom';
import { fetchProblems, fetchProblem, runCode, submitCode } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Pill, EmptyState, Stat } from '../components/Bits.jsx';

// CodeMirror is large, so it loads only when a problem is opened
const CodeEditor = lazy(() => import('../components/CodeEditor.jsx'));
const LANG_LABEL = { javascript: 'JavaScript', python: 'Python 3', c: 'C', cpp: 'C++', java: 'Java' };
const VERDICT = {
  accepted: { text: 'Accepted', tone: 'sage' },
  passed: { text: 'Passed', tone: 'sage' },
  wrong_answer: { text: 'Wrong answer', tone: 'ember' },
  runtime_error: { text: 'Runtime error', tone: 'ember' },
  time_limit: { text: 'Time limit exceeded', tone: 'ember' },
  compile_error: { text: 'Compilation error', tone: 'ember' },
};
const diffTone = { easy: 'sage', medium: 'amber', hard: 'ember' };
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage unavailable: drafts just aren't kept */
    }
  },
};

export function CodingList() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');
  useEffect(() => {
    fetchProblems().then(setData).catch((e) => setError(e?.message || 'Could not load problems'));
  }, []);
  const shown = useMemo(() => (data?.problems || []).filter((p) => !filter || p.difficulty === filter), [data, filter]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Coding round" title={['Write code.', 'Pass the hidden tests.']} subtitle="Read from standard input, print to standard output. Run the samples as often as you like; a submission is judged against hidden tests too." />
      {error ? <div className="text-sm text-ember-300">{error}</div> : null}
      {data ? (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3 rounded-3xl border border-white/[0.08] p-5 sm:max-w-lg">
            <Stat label="Solved">{data.summary.solved}<span className="text-base text-white/40">/{data.summary.totalProblems}</span></Stat>
            <Stat label="Submissions">{data.summary.submissions}</Stat>
            <Stat label="Acceptance">{data.summary.acceptance ?? '—'}{data.summary.acceptance !== null ? '%' : ''}</Stat>
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            {['', 'easy', 'medium', 'hard'].map((d) => (
              <button key={d || 'all'} onClick={() => setFilter(d)} aria-pressed={filter === d} className={`rounded-full px-4 py-2 text-sm capitalize ${filter === d ? 'bg-stone-100 text-ink' : 'border border-white/12 text-white/70 hover:bg-white/[0.06]'}`}>{d || 'All'}</button>
            ))}
          </div>
          {shown.length ? (
            <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
              {shown.map((p) => (
                <Link key={p.id} to={`/practice/coding/${p.slug}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-white/[0.03]">
                  <span className={`w-5 text-center ${p.solved ? 'text-sage-300' : 'text-white/25'}`} aria-label={p.solved ? 'Solved' : 'Not solved'}>{p.solved ? '✓' : '○'}</span>
                  <span className="min-w-0 flex-1 font-semibold">{p.title}</span>
                  <Pill className="capitalize">{p.topic}</Pill>
                  <Pill tone={diffTone[p.difficulty]} className="capitalize">{p.difficulty}</Pill>
                  <span className="w-16 text-right font-mono text-xs text-white/45">+{p.xp} XP</span>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No problems here yet" />}
        </>
      ) : !error ? <Spinner /> : null}
    </div>
  );
}

const Pre = ({ children, className = '' }) => <pre className={`max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-white/[0.04] px-3 py-2 font-mono text-xs ${className}`}>{children || ' '}</pre>;

export function CodingProblem() {
  const { slug } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const [lang, setLang] = useState(() => (Object.hasOwn(LANG_LABEL, store.get('coding.lang') || '') ? store.get('coding.lang') : 'javascript'));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'run' | 'submit' | null
  const [run, setRun] = useState(null);
  const [sub, setSub] = useState(null);
  const [custom, setCustom] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const draftKey = `coding.draft.${slug}.${lang}`;

  useEffect(() => {
    setP(null);
    setRun(null);
    setSub(null);
    fetchProblem(slug).then(setP).catch((e) => setError(e?.message || 'Problem not found'));
  }, [slug]);
  useEffect(() => {
    if (p) setCode(store.get(draftKey) ?? p.starter?.[lang] ?? '');
  }, [p, lang, draftKey]);

  function edit(v) {
    setCode(v);
    store.set(draftKey, v);
  }
  function switchLang(l) {
    setLang(l);
    store.set('coding.lang', l);
  }
  async function go(kind) {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'run') {
        setSub(null);
        setRun(await runCode(slug, { language: lang, code, ...(custom ? { customInput } : {}) }));
      } else {
        setRun(null);
        const s = await submitCode(slug, { language: lang, code });
        setSub(s);
        fetchProblem(slug).then((x) => setP(x)).catch(() => {});
      }
    } catch (e) {
      setError(e?.message || 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }

  if (!p) return <div className="mx-auto max-w-6xl px-4 py-24 text-center">{error ? <div className="text-ember-300">{error} · <Link to="/practice/coding" className="underline">All problems</Link></div> : <Spinner />}</div>;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <Proctored kind="coding" refId={slug} active={Boolean(p)} />
      <Link to="/practice/coding" className="text-sm text-white/55 hover:text-white">← All problems</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={diffTone[p.difficulty]} className="capitalize">{p.difficulty}</Pill>
              <Pill className="capitalize">{p.topic}</Pill>
              {p.solved ? <Pill tone="sage">✓ Solved</Pill> : <Pill>+{p.xp} XP</Pill>}
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold">{p.title}</h1>
          </div>
          <p className="whitespace-pre-wrap text-white/80">{p.statement}</p>
          {p.inputFormat ? <div><div className="label-mono">Input</div><p className="mt-1 text-sm text-white/70">{p.inputFormat}</p></div> : null}
          {p.outputFormat ? <div><div className="label-mono">Output</div><p className="mt-1 text-sm text-white/70">{p.outputFormat}</p></div> : null}
          {p.samples.map((s, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-2">
              <div><div className="label-mono mb-1">Sample input {i + 1}</div><Pre>{s.input}</Pre></div>
              <div><div className="label-mono mb-1">Expected output</div><Pre>{s.expected}</Pre></div>
            </div>
          ))}
          <div className="text-xs text-white/45">+ {p.hiddenCount} hidden test{p.hiddenCount === 1 ? '' : 's'} on submit · time limit {p.timeLimitMs / 1000}s per test</div>
          {p.submissions?.length ? (
            <div>
              <div className="label-mono">Your submissions</div>
              <div className="mt-2 space-y-1">
                {p.submissions.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 text-xs text-white/60">
                    <span className="w-20 font-mono text-white/40">{new Date(s.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    <span className="w-20">{LANG_LABEL[s.language]}</span>
                    <span className={s.status === 'accepted' ? 'text-sage-300' : 'text-ember-300'}>{VERDICT[s.status]?.text || s.status}</span>
                    <span className="ml-auto font-mono">{s.passed}/{s.total}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Language">
              {p.languages.map(({ key, label }) => (
                <button key={key} role="radio" aria-checked={lang === key} title={label} onClick={() => switchLang(key)} className={`rounded-full px-4 py-1.5 text-sm ${lang === key ? 'bg-stone-100 text-ink' : 'border border-white/12 text-white/70 hover:bg-white/[0.06]'}`}>{LANG_LABEL[key] || label}</button>
              ))}
            </div>
            <button className="text-xs text-white/50 hover:text-white" onClick={() => window.confirm('Reset to the starter code?') && edit(p.starter?.[lang] || '')}>Reset code</button>
          </div>
          <Suspense fallback={<div className="flex h-[420px] items-center justify-center rounded-2xl border border-white/10 bg-[#141110]"><Spinner /></div>}>
            <CodeEditor value={code} onChange={edit} language={lang} label={`${LANG_LABEL[lang]} solution`} />
          </Suspense>
          {lang === 'java' ? <div className="text-xs text-white/45">Java: keep your code in <code className="font-mono">public class Main</code>.</div> : null}
          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} className="accent-[#E8A06A]" /> Run with my own input
          </label>
          {custom ? <TextArea className="h-24 font-mono text-xs" value={customInput} onChange={(e) => setCustomInput(e.target.value)} placeholder="stdin…" aria-label="Custom input" /> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => go('run')} disabled={Boolean(busy) || !code.trim()}>{busy === 'run' ? 'Running…' : custom ? 'Run with input' : 'Run samples'}</Button>
            <Button onClick={() => go('submit')} disabled={Boolean(busy) || !code.trim()}>{busy === 'submit' ? 'Judging…' : 'Submit →'}</Button>
          </div>
          {error ? <div className="rounded-2xl bg-ember-600/15 px-4 py-3 text-sm text-ember-300" role="alert">{error}</div> : null}

          {run?.status === 'compile_error' || sub?.status === 'compile_error' ? (
            <div className="rounded-3xl border border-ember-600/40 bg-ember-600/[0.06] p-5" aria-live="polite">
              <div className="label-mono">Compilation error</div>
              <Pre className="mt-2 max-h-64 text-ember-300">{(run || sub).compileOutput}</Pre>
            </div>
          ) : null}
          {run?.custom && run.status !== 'compile_error' ? (
            <div className="rounded-3xl border border-white/[0.08] p-5">
              <div className="label-mono">Output {run.timedOut ? '· timed out' : run.exitCode !== 0 ? `· exit code ${run.exitCode}` : ''} <span className="text-white/35">{run.timeMs}ms</span></div>
              <Pre className="mt-2">{run.stdout}</Pre>
              {run.stderr ? <Pre className="mt-2 text-ember-300">{run.stderr}</Pre> : null}
            </div>
          ) : null}
          {run && !run.custom && run.status !== 'compile_error' ? (
            <div className="rounded-3xl border border-white/[0.08] p-5" aria-live="polite">
              <div className="flex items-center justify-between">
                <div className="label-mono">Sample tests</div>
                <span className="font-mono text-sm">{run.passed}/{run.total} passed</span>
              </div>
              <div className="mt-3 space-y-3">
                {run.cases.map((c, i) => (
                  <details key={i} open={c.verdict !== 'passed'} className="rounded-2xl bg-white/[0.03] p-3">
                    <summary className="flex cursor-pointer items-center gap-2 text-sm">
                      <Pill tone={VERDICT[c.verdict]?.tone}>{VERDICT[c.verdict]?.text}</Pill> Sample {i + 1} <span className="ml-auto font-mono text-xs text-white/40">{c.timeMs}ms</span>
                    </summary>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div><div className="label-mono mb-1">Expected</div><Pre>{c.expected}</Pre></div>
                      <div><div className="label-mono mb-1">Your output</div><Pre>{c.actual}</Pre></div>
                    </div>
                    {c.stderr ? <Pre className="mt-2 text-ember-300">{c.stderr}</Pre> : null}
                  </details>
                ))}
              </div>
            </div>
          ) : null}
          {sub && sub.status !== 'compile_error' ? (
            <div className={`rounded-3xl p-6 ${sub.status === 'accepted' ? 'bg-stone-100 text-ink' : 'border border-ember-600/40 bg-ember-600/[0.06]'}`} aria-live="polite">
              <div className={`label-mono ${sub.status === 'accepted' ? '!text-ink/55' : ''}`}>Submission</div>
              <div className="mt-2 font-display text-3xl font-semibold">{VERDICT[sub.status]?.text || sub.status}</div>
              <div className={`mt-1 text-sm ${sub.status === 'accepted' ? 'text-ink/60' : 'text-white/60'}`}>{sub.passed} of {sub.total} tests passed · slowest {sub.timeMs}ms</div>
              {sub.xp ? <div className="mt-3 text-sm font-semibold">+{sub.xp.amount} XP{sub.xp.newBadges?.length ? ' · new badge!' : ''}</div> : null}
              {sub.firstFailure ? (
                <div className="mt-4 space-y-2 text-sm">
                  <div>Failed on test {sub.firstFailure.index + 1}{sub.firstFailure.hidden ? ' (hidden — check edge cases: empty input, negatives, large numbers)' : ''}.</div>
                  {!sub.firstFailure.hidden ? (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div><div className="label-mono mb-1">Input</div><Pre>{sub.firstFailure.input}</Pre></div>
                      <div><div className="label-mono mb-1">Expected</div><Pre>{sub.firstFailure.expected}</Pre></div>
                      <div><div className="label-mono mb-1">Your output</div><Pre>{sub.firstFailure.actual}</Pre></div>
                    </div>
                  ) : null}
                  {sub.firstFailure.stderr ? <Pre className="text-ember-300">{sub.firstFailure.stderr}</Pre> : null}
                </div>
              ) : null}
              {sub.status === 'accepted' ? <Link to="/practice/coding" className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">Next problem →</Link> : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
