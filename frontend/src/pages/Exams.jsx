import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchExams, examHistory, startExam, fetchExamAttempt, saveExamAnswer, submitExam } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { BigTimer, RollingNumber } from '../components/RollingNumber.jsx';
import { Pill, EmptyState } from '../components/Bits.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { QuestionCard, ReviewList } from '../components/QuestionRunner.jsx';
import { Reveal } from '../components/Reveal.jsx';
import { useExamProctor, FullscreenGate, ProctorWarning } from '../components/ExamProctor.jsx';
import { Proctored } from '../components/Proctored.jsx';

/** List of configured exams + history. */
export function ExamList() {
  const navigate = useNavigate();
  const [exams, setExams] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchExams().then(setExams).catch((e) => setError(e?.message));
    examHistory().then(setHistory).catch(() => {});
  }, []);

  async function go(id) {
    setBusy(id);
    setError(null);
    try {
      const attempt = await startExam(id);
      navigate(`/practice/exams/attempt/${attempt.id}`);
    } catch (e) {
      setError(e?.message || 'Could not start the exam');
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Online mock examination" title={['Real exam conditions.', 'Real marking.']} subtitle="Timed papers with negative marking, mark-for-review and automatic submission when time runs out. Your answers save as you go." />
      {error ? <div className="mb-4 text-sm text-ember-300">{error}</div> : null}
      {!exams ? (
        <div className="flex items-center gap-3 text-white/60"><Spinner /> Loading exams…</div>
      ) : exams.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {exams.map((e, i) => (
            <Reveal key={e.id} delay={i * 0.05} className="flex flex-col rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6">
              <div className="font-display text-xl font-semibold">{e.title}</div>
              <p className="mt-2 flex-1 text-sm text-white/60">{e.description}</p>
              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-4">
                <div><div className="label-mono">Questions</div><div className="mt-1 font-display text-xl">{e.questionCount}</div></div>
                <div><div className="label-mono">Time</div><div className="mt-1 font-display text-xl">{e.durationMin}m</div></div>
                <div><div className="label-mono">Pass</div><div className="mt-1 font-display text-xl">{e.passPercent}%</div></div>
              </div>
              <div className="mt-3 text-xs text-white/50">
                +{e.marksPerCorrect} per correct · −{e.negativeMark} per wrong · 0 for unanswered
                {e.categories.length ? ` · ${e.categories.map((c) => c.replace('_', ' ')).join(', ')}` : ' · all sections'}
              </div>
              {e.requireFullscreen || e.maxTabSwitches ? (
                <div className="mt-2 text-xs text-ember-300">Proctored{e.requireFullscreen ? ' · full screen' : ''}{e.maxTabSwitches ? ` · ends after ${e.maxTabSwitches} tab switches` : ''}</div>
              ) : null}
              <Button className="mt-5" onClick={() => go(e.id)} disabled={busy === e.id}>{busy === e.id ? 'Starting…' : 'Start exam →'}</Button>
            </Reveal>
          ))}
        </div>
      ) : (
        <EmptyState title="No exams yet">An admin needs to configure one.</EmptyState>
      )}

      {history.length ? (
        <div className="mt-10">
          <div className="label-mono">Your results</div>
          <div className="mt-3 divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
            {history.map((h) => (
              <Link key={h.id} to={`/practice/exams/attempt/${h.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm hover:bg-white/[0.02]">
                <span className="w-20 font-mono text-[11px] text-white/40">{new Date(h.submittedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                <span className="min-w-0 flex-1 truncate">{h.title}</span>
                {h.status === 'auto_submitted' ? <Pill>Auto-submitted</Pill> : null}
                <Pill tone={h.result?.passed ? 'sage' : 'ember'}>{h.result?.passed ? 'Passed' : 'Not passed'}</Pill>
                <span className="w-24 text-right font-display">{h.result?.score}/{h.result?.maxScore}</span>
                <span className="w-14 text-right text-white/60">{h.result?.percent}%</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Running exam (or its result if finished). */
export function ExamAttempt() {
  const { id } = useParams();
  const [a, setA] = useState(null);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [now, setNow] = useState(Date.now());
  const offset = useRef(0);

  const apply = useCallback((att) => {
    if (att?.serverTime) offset.current = new Date(att.serverTime).getTime() - Date.now();
    setA(att);
  }, []);

  useEffect(() => {
    fetchExamAttempt(id).then(apply).catch((e) => setError(e?.message || 'Could not load the exam'));
  }, [id, apply]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const running = a?.status === 'in_progress';
  const left = running ? Math.max(0, Math.ceil((new Date(a.deadline).getTime() - (now + offset.current)) / 1000)) : null;

  const finish = useCallback(async () => {
    setConfirm(false);
    setSaving(true);
    try {
      apply(await submitExam(id));
    } catch (e) {
      setError(e?.message || 'Could not submit');
    } finally {
      setSaving(false);
    }
  }, [id, apply]);

  const proctor = useExamProctor(a, apply);

  // Time up: submit (the server would auto-submit anyway)
  useEffect(() => {
    if (running && left === 0) finish();
  }, [running, left, finish]);

  async function save(patch) {
    const prev = a.answers[index];
    const next = { ...prev, ...patch };
    setA((x) => ({ ...x, answers: x.answers.map((v, i) => (i === index ? next : v)) })); // optimistic
    setSaving(true);
    setError(null);
    try {
      await saveExamAnswer(id, { index, ...patch });
    } catch (e) {
      setA((x) => ({ ...x, answers: x.answers.map((v, i) => (i === index ? prev : v)) }));
      setError(e?.message || 'Could not save');
      if (e?.status === 409) fetchExamAttempt(id).then(apply);
    } finally {
      setSaving(false);
    }
  }

  if (error && !a) return <div className="mx-auto max-w-3xl px-4 py-12 text-white/70">{error}</div>;
  if (!a) return <div className="mx-auto max-w-3xl px-4 py-12 flex items-center gap-3 text-white/60"><Spinner /> Loading exam…</div>;

  // ------------------------------------------------------------ result
  if (!running) {
    const r = a.result;
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
        <div className={`relative overflow-hidden rounded-[32px] p-8 grain ${r.passed ? 'bg-stone-100 text-ink' : 'bg-ink-700 text-white border border-white/10'}`}>
          <div className={`label-mono ${r.passed ? '!text-ink/55' : ''}`}>{a.config.title} · {a.status === 'auto_submitted' ? 'auto-submitted when time ran out' : 'submitted'}</div>
          <div className="mt-3 flex flex-wrap items-end gap-6">
            <div className="text-[clamp(3.5rem,10vw,7rem)] font-semibold leading-none">
              <RollingNumber value={r.percent} format={(v) => v.toFixed(1)} />
              <span className="font-display text-3xl opacity-40">%</span>
            </div>
            <div className="pb-3 font-display text-2xl">{r.passed ? 'Passed ✓' : `Not passed (needs ${a.config.passPercent}%)`}</div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[['Score', `${r.score}/${r.maxScore}`], ['Correct', r.correct], ['Wrong', `${r.wrong} (−${(r.wrong * a.config.negativeMark).toFixed(2)})`], ['Unanswered', r.unanswered]].map(([k, v]) => (
              <div key={k}><div className={`label-mono ${r.passed ? '!text-ink/55' : ''}`}>{k}</div><div className="mt-1 font-display text-2xl">{v}</div></div>
            ))}
          </div>
          {a.integrity && (a.integrity.tabSwitches || a.integrity.fullscreenExits) ? (
            <div className={`mt-4 text-sm ${r.passed ? 'text-ink/70' : 'text-ember-300'}`}>
              {a.integrity.endedEarly ? 'Ended early for leaving the exam too often. ' : ''}Recorded: {a.integrity.tabSwitches} tab switch{a.integrity.tabSwitches === 1 ? '' : 'es'}{a.integrity.fullscreenExits ? `, ${a.integrity.fullscreenExits} full-screen exit${a.integrity.fullscreenExits === 1 ? '' : 's'}` : ''}.
            </div>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/practice/exams"><Button variant={r.passed ? 'light' : 'primary'} className={r.passed ? '!bg-ink !text-stone-100' : ''}>Back to exams</Button></Link>
            <Link to="/practice/aptitude"><Button variant="ghost">Practise weak topics</Button></Link>
          </div>
        </div>
        {r.perCategory ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(r.perCategory).map(([c, v]) => (
              <div key={c} className="rounded-3xl border border-white/[0.08] p-5">
                <div className="label-mono capitalize">{c.replace('_', ' ')}</div>
                <div className="mt-2 font-display text-2xl">{v.correct}/{v.total}</div>
                <div className="mt-1 text-xs text-white/50">{v.wrong} wrong · {v.unanswered} skipped</div>
              </div>
            ))}
          </div>
        ) : null}
        <div className="mt-8"><ReviewList items={a.questions} /></div>
      </div>
    );
  }

  // ------------------------------------------------------------ runner
  const q = a.questions[index];
  const cur = a.answers[index];
  const counts = a.answers.reduce((acc, x) => ({ answered: acc.answered + (x.selected >= 0 ? 1 : 0), marked: acc.marked + (x.marked ? 1 : 0) }), { answered: 0, marked: 0 });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <Proctored kind="exam" refId={a.id} active={running} />
      {proctor.needsFullscreen ? <FullscreenGate max={proctor.max} /> : null}
      <ProctorWarning text={proctor.warning} onClose={proctor.dismiss} />
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="label-mono">{a.config.title}</div>
          <div className="mt-2 font-display text-3xl font-semibold leading-none">
            Q{String(index + 1).padStart(2, '0')}<span className="text-white/30"> / {a.questions.length}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="label-mono">Time left</div>
          <div className="mt-2 text-5xl font-semibold leading-none" aria-live="off"><BigTimer seconds={left} warnBelow={60} /></div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div data-exam-question className="select-none">
            <QuestionCard q={q} selected={cur.selected} onSelect={(k) => save({ selected: k })} disabled={saving && false} />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>← Previous</Button>
            <Button variant={cur.marked ? 'danger' : 'ghost'} onClick={() => save({ marked: !cur.marked })}>{cur.marked ? '★ Marked for review' : '☆ Mark for review'}</Button>
            {index < a.questions.length - 1 ? <Button onClick={() => setIndex((i) => i + 1)}>Save & next →</Button> : <Button onClick={() => setConfirm(true)}>Finish exam</Button>}
          </div>
          <div className="mt-2 h-5 text-xs text-white/45">{saving ? 'Saving…' : cur.selected >= 0 || cur.marked ? 'Saved ✓' : ''}</div>
          {error ? <div className="text-sm text-ember-300">{error}</div> : null}
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-3xl border border-white/[0.08] p-5">
            <div className="label-mono">Question palette</div>
            <div className="mt-4 grid grid-cols-6 gap-2">
              {a.answers.map((x, i) => (
                <button
                  key={i}
                  onClick={() => setIndex(i)}
                  aria-label={`Question ${i + 1}${x.selected >= 0 ? ', answered' : ''}${x.marked ? ', marked' : ''}`}
                  className={`relative grid h-10 place-items-center rounded-xl text-sm font-mono transition focus-ring ${
                    i === index ? 'ring-2 ring-ember-400' : ''
                  } ${x.selected >= 0 ? 'bg-sage-400/25 text-sage-300' : 'bg-white/[0.05] text-white/60'}`}
                >
                  {i + 1}
                  {x.marked ? <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-ember-400" /> : null}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-1.5 text-xs text-white/60">
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-sage-400/40" /> Answered · {counts.answered}</div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-white/10" /> Not answered · {a.questions.length - counts.answered}</div>
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-ember-400" /> Marked for review · {counts.marked}</div>
            </div>
            <div className="mt-4 border-t border-white/[0.06] pt-4 text-xs text-white/45">
              +{a.config.marksPerCorrect} correct · −{a.config.negativeMark} wrong · 0 skipped. Unsure? Leaving it blank costs nothing.
            </div>
            <Button className="mt-4 w-full" onClick={() => setConfirm(true)}>Submit exam</Button>
          </div>
        </aside>
      </div>

      {confirm ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-ink-800 p-6">
            <h2 id="confirm-title" className="font-display text-xl font-semibold">Submit your exam?</h2>
            <p className="mt-2 text-sm text-white/65">
              {counts.answered} of {a.questions.length} answered{counts.marked ? `, ${counts.marked} marked for review` : ''}. You can’t change answers after submitting.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(false)}>Keep working</Button>
              <Button onClick={finish} disabled={saving}>Submit</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
