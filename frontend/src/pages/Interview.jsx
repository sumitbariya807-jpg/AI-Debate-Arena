import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchCatalog, startInterview, answerInterview, interviewHistory } from '../api/practice';
import { SectionHeader } from '../components/SectionHeader.jsx';
import { Button } from '../components/Button.jsx';
import { TextArea } from '../components/TextArea.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { RollingNumber } from '../components/RollingNumber.jsx';
import { Meter, Pill } from '../components/Bits.jsx';
import { VoiceButton, SpeakButton } from '../components/VoiceInput.jsx';
import { CoachPanel } from '../components/Coach.jsx';
import { ResumeDropzone } from '../components/ResumeDropzone.jsx';
import { Proctored } from '../components/Proctored.jsx';

export function Interview() {
  const [roles, setRoles] = useState([]);
  const [role, setRole] = useState('software');
  const [category, setCategory] = useState('mixed');
  const [resume, setResume] = useState('');
  const [showResume, setShowResume] = useState(false);
  const [iv, setIv] = useState(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const endRef = useRef(null);

  useEffect(() => {
    fetchCatalog().then((c) => setRoles(c.roles || [])).catch(() => {});
    interviewHistory().then(setHistory).catch(() => {});
  }, []);
  // Braces matter: newer browsers return a Promise from scrollIntoView, and
  // React would try to call any returned value as the effect's cleanup.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [iv?.index]);

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      setIv(await startInterview(role, category, showResume ? resume : ''));
      setAnswer('');
    } catch (e) {
      setError(e?.message || 'Could not start');
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (answer.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      setIv(await answerInterview(iv.id, answer.trim()));
      setAnswer('');
    } catch (e) {
      setError(e?.message || 'Could not send your answer');
    } finally {
      setBusy(false);
    }
  }

  if (!iv) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
        <SectionHeader kicker="Mock interview" title={['Five questions.', 'Real feedback.']} subtitle="Answer like it’s the real thing. Type or use your voice; you’ll get scored on relevance, structure, clarity and depth." />
        <div className="rounded-3xl border border-white/[0.08] p-6">
          <div className="label-mono">Job role</div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Role">
            {roles.map((r) => (
              <button
                key={r.role}
                role="radio"
                aria-checked={role === r.role}
                onClick={() => { setRole(r.role); if (!r.categories.includes(category)) setCategory(r.categories[0]); }}
                className={`rounded-full border px-4 py-2 text-sm transition focus-ring ${role === r.role ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75 hover:bg-white/[0.06]'}`}
              >
                {r.roleName}
              </button>
            ))}
          </div>
          <div className="label-mono mt-6">Interview type</div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Interview type">
            {(roles.find((r) => r.role === role)?.categories || []).map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={category === c}
                onClick={() => setCategory(c)}
                className={`rounded-full border px-4 py-2 text-sm capitalize transition focus-ring ${category === c ? 'border-ember-400 bg-ember-400 text-ink' : 'border-white/15 text-white/75 hover:bg-white/[0.06]'}`}
              >
                {c === 'hr' ? 'HR' : c}
              </button>
            ))}
          </div>
          <label className="mt-6 flex items-center gap-2 text-sm text-white/75">
            <input type="checkbox" checked={showResume} onChange={(e) => setShowResume(e.target.checked)} className="h-4 w-4 accent-[#E8A06A]" />
            Personalise with my résumé (adds questions about your projects and skills)
          </label>
          {showResume ? (
            <div className="mt-3">
              <ResumeDropzone onText={setResume} disabled={busy} />
              <div className="mt-4 mb-1 text-xs text-white/50">Or paste / edit the text:</div>
              <TextArea className="h-40" maxLength={6000} value={resume} onChange={(e) => setResume(e.target.value)} placeholder="Paste your résumé text: education, projects, skills…" />
              <div className="mt-1 text-xs text-white/40">{resume.length}/6000 · Used only for this interview’s questions.</div>
            </div>
          ) : null}
          <Button className="mt-6" size="lg" onClick={begin} disabled={busy || !roles.some((r) => r.role === role) || (showResume && resume.trim().length < 40)}>
            {busy ? 'Preparing…' : 'Begin interview →'}
          </Button>
          {error ? <div className="mt-3 text-sm text-ember-300">{error}</div> : null}
        </div>
        {history.length ? (
          <div className="mt-8">
            <div className="label-mono">Past interviews</div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {history.slice(0, 6).map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-2xl bg-white/[0.03] px-4 py-3 text-sm">
                  <span className="text-white/70">{h.roleName} · <span className="capitalize">{h.category === 'hr' ? 'HR' : h.category}</span></span>
                  <span className="font-display">{h.overall ?? '—'}/10</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const done = iv.status === 'completed';
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
      <Proctored kind="interview" refId={iv.id} active={iv.status === 'in_progress'} onBlocked={() => setError('Blocked after repeated proctoring violations.')} />
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <div className="label-mono">Mock interview · {iv.roleName} · {iv.category === 'hr' ? 'HR' : iv.category}{iv.usedResume ? ' · résumé' : ''}</div>
          <div className="mt-2 font-display text-3xl font-semibold">
            {done ? 'Interview complete' : iv.currentKind === 'followup' ? 'Follow-up question' : `Question ${Math.min(iv.baseAnswered + 1, iv.plannedBase)} of ${iv.plannedBase}`}
          </div>
        </div>
        <div className="flex gap-1.5">
          {Array.from({ length: iv.plannedBase }, (_, i) => (
            <span key={i} className={`h-2 w-8 rounded-full ${i < iv.baseAnswered || done ? 'bg-ember-400' : i === iv.baseAnswered ? 'bg-white/50' : 'bg-white/10'}`} />
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {iv.transcript.map((t, i) => (
            <div key={i} className="space-y-2">
              <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-white/[0.06] px-4 py-3 text-sm">
                <div className="label-mono mb-1">Interviewer{t.kind === 'followup' ? ' · follow-up' : t.kind === 'resume' ? ' · from your résumé' : ''}</div>
                {t.question}
              </div>
              <div className="ml-auto max-w-[90%] rounded-2xl rounded-br-md bg-ember-400/90 px-4 py-3 text-sm text-ink whitespace-pre-wrap">{t.answer || '(no answer)'}</div>
              {done && iv.feedback?.perQuestion?.find((p) => p.index === i) ? (
                <div className="ml-auto max-w-[90%] text-right text-xs text-white/55">
                  {iv.feedback.perQuestion.find((p) => p.index === i).score}/10 · {iv.feedback.perQuestion.find((p) => p.index === i).comment}
                </div>
              ) : null}
            </div>
          ))}

          {!done ? (
            <motion.div key={iv.index} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-white/[0.06] px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="label-mono">Interviewer{iv.currentKind === 'followup' ? ' · follow-up' : iv.currentKind === 'resume' ? ' · from your résumé' : ''}</span>
                  <SpeakButton text={iv.currentQuestion} />
                </div>
                <div className="mt-1 font-medium">{iv.currentQuestion}</div>
              </div>
              {busy && iv.baseAnswered >= iv.plannedBase - 1 ? (
                <div className="flex items-center gap-3 text-sm text-white/60">
                  <Spinner /> Evaluating your interview…
                </div>
              ) : (
                <div className="rounded-3xl border border-white/[0.08] p-4">
                  <TextArea className="h-36" value={answer} maxLength={3000} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer… (try Situation → Task → Action → Result)" disabled={busy} />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <VoiceButton onText={(t) => setAnswer((a) => (a ? `${a} ${t}` : t))} disabled={busy} />
                    <Button onClick={send} disabled={busy || answer.trim().length < 2}>
                      {busy ? 'Sending…' : 'Send answer →'}
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          ) : null}
          <div ref={endRef} />
          {error ? <div className="text-sm text-ember-300">{error}</div> : null}
        </div>

        <div className="lg:col-span-4 space-y-4">
          {done ? (
            <div className="rounded-3xl bg-stone-100 p-6 text-ink">
              <div className="label-mono !text-ink/55">Overall</div>
              <div className="mt-2 text-6xl font-semibold leading-none">
                <RollingNumber value={iv.scores.overall} format={(v) => v.toFixed(1)} />
              </div>
              <div className="mt-1 text-sm text-ink/55">{iv.judgeSource === 'gemini' ? 'Scored by AI' : 'Estimated by automatic checks'}</div>
              <div className="mt-5 space-y-3 [&_*]:!text-ink [&_.bg-white\/\[0\.07\]]:!bg-ink/10">
                {[['relevance', 'Relevance'], ['structure', 'Structure'], ['clarity', 'Clarity'], ['depth', 'Depth']].map(([k, l]) => (
                  <Meter key={k} label={l} value={iv.scores[k]} color="bg-ember-600" />
                ))}
              </div>
            </div>
          ) : (
            <CoachPanel text={answer} />
          )}
          {done ? (
            <div className="rounded-3xl border border-white/[0.08] p-5 text-sm">
              <p className="text-white/75">{iv.feedback.summary}</p>
              {iv.feedback.strengths?.length ? (
                <>
                  <div className="label-mono mt-4 !text-sage-300">What worked</div>
                  <ul className="mt-2 space-y-1 text-white/75">{iv.feedback.strengths.map((s, i) => <li key={i}>• {s}</li>)}</ul>
                </>
              ) : null}
              <div className="label-mono mt-4 !text-ember-300">To improve</div>
              <ul className="mt-2 space-y-1 text-white/75">{iv.feedback.improvements.map((s, i) => <li key={i}>• {s}</li>)}</ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setIv(null)}>New interview</Button>
                <Link to="/practice"><Button size="sm" variant="ghost">Practice zone</Button></Link>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-white/[0.08] p-5 text-sm text-white/60">
              <Pill tone="amber">Tip</Pill>
              <p className="mt-3">Lead with the answer, then one specific example with a number. End with what you learned or the result.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
