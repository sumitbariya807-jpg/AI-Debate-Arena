// Personal study plan: a 1–4 week day-by-day schedule built from the user's
// own analytics (weakest topics first, untried sections next), with a daily
// challenge, topic drills, coding problems, interviews and a weekly mock exam.
import { StudyPlan } from '../models/StudyPlan.js';
import { CodingProblem, CodeSubmission } from '../models/Coding.js';
import { ExamConfig } from '../models/Assessment.js';
import { assessmentAnalytics, activeCategoryKeys } from './assessments.js';
import { EngineError } from './debateEngine.js';

const dayKey = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (key, n) => dayKey(new Date(`${key}T00:00:00Z`).getTime() + n * 86_400_000);
const pretty = (c) => c.replace(/_/g, ' ');
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();

/** Pure plan builder, exported for tests. */
export function buildDays({ startDate, weeks, minutesPerDay, focus, codingSlugs, examId, targetRole }) {
  const slots = minutesPerDay >= 90 ? 4 : minutesPerDay >= 60 ? 3 : minutesPerDay >= 30 ? 2 : 1;
  const days = [];
  let f = 0;
  let c = 0;
  for (let d = 0; d < weeks * 7; d++) {
    const date = addDays(startDate, d);
    const dow = d % 7; // day within the plan's week
    const tasks = [{ kind: 'daily', label: 'Daily challenge (5 questions)', to: '/practice/aptitude?mode=daily', minutes: 8 }];
    const topic = focus.length ? focus[f++ % focus.length] : null;
    if (dow === 6) {
      tasks.push({ kind: 'exam', label: 'Full mock exam under time pressure', to: examId ? `/practice/exams?start=${examId}` : '/practice/exams', minutes: 30 });
    } else {
      if (topic && slots >= 1) {
        tasks.push({
          kind: 'aptitude',
          label: topic.topic ? `Drill: ${topic.topic} (${pretty(topic.category)})` : `Practise ${pretty(topic.category)}`,
          to: `/practice/aptitude?${qs({ mode: 'topic', category: topic.category, topic: topic.topic })}`,
          minutes: 15,
        });
      }
      if (slots >= 2 && codingSlugs.length && dow % 2 === 0) {
        const slug = codingSlugs[c++ % codingSlugs.length];
        tasks.push({ kind: 'coding', label: `Coding problem: ${slug.replace(/-/g, ' ')}`, to: `/practice/coding/${slug}`, minutes: 25 });
      }
      if (slots >= 2 && (dow === 2 || dow === 5)) {
        tasks.push({ kind: 'interview', label: `Mock interview${targetRole ? ` (${targetRole})` : ''}`, to: '/practice/interview', minutes: 20 });
      }
      if (slots >= 3 && dow === 3) tasks.push({ kind: 'debate', label: 'One debate to sharpen communication', to: '/topics', minutes: 20 });
      if (slots >= 4 && dow % 2 === 1) tasks.push({ kind: 'aptitude', label: 'Timed mixed set (10 questions)', to: '/practice/aptitude?mode=timed', minutes: 12 });
    }
    days.push({ date, focus: dow === 6 ? 'Weekly mock exam' : topic ? (topic.topic || pretty(topic.category)) : 'Mixed practice', tasks });
  }
  return days;
}

export async function generatePlan(userId, { weeks = 2, minutesPerDay = 45, goal = '', targetRole = '', now = Date.now() } = {}) {
  const [analytics, categories, problems, solved, exam] = await Promise.all([
    assessmentAnalytics(userId),
    activeCategoryKeys(),
    CodingProblem.find({ active: true }).select('slug difficulty').lean(),
    CodeSubmission.distinct('problemId', { userId, status: 'accepted' }),
    ExamConfig.findOne({ active: true }).sort({ createdAt: 1 }).select('_id').lean(),
  ]);

  // Focus order: weakest topics (<75%), then sections never tried, then the
  // weakest sections, then everything else, so the plan always has content.
  const focus = [];
  const seen = new Set();
  const push = (category, topic = null, accuracy = null) => {
    const k = `${category}|${topic || ''}`;
    if (seen.has(k)) return;
    seen.add(k);
    focus.push({ category, topic, accuracy });
  };
  analytics.topics.filter((t) => t.attempted >= 2 && t.accuracy < 75).sort((a, b) => a.accuracy - b.accuracy).forEach((t) => push(t.category, t.topic, t.accuracy));
  categories.filter((c) => !analytics.categories[c]).forEach((c) => push(c));
  Object.entries(analytics.categories).sort((a, b) => a[1].accuracy - b[1].accuracy).forEach(([c, v]) => push(c, null, v.accuracy));
  categories.forEach((c) => push(c));

  const solvedSet = new Set(solved.map(String));
  const order = { easy: 0, medium: 1, hard: 2 };
  const codingSlugs = problems.filter((p) => !solvedSet.has(String(p._id))).sort((a, b) => order[a.difficulty] - order[b.difficulty]).map((p) => p.slug);

  const startDate = dayKey(now);
  const days = buildDays({ startDate, weeks, minutesPerDay, focus, codingSlugs, examId: exam?._id ? String(exam._id) : null, targetRole });
  const plan = await StudyPlan.findOneAndUpdate(
    { userId },
    { $set: { weeks, minutesPerDay, goal, startDate, focusTopics: focus.slice(0, 6), days } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  return planView(plan, now);
}

export function planView(plan, now = Date.now()) {
  if (!plan) return null;
  const today = dayKey(now);
  const all = plan.days.flatMap((d) => d.tasks);
  const done = all.filter((t) => t.done).length;
  const todayIndex = plan.days.findIndex((d) => d.date === today);
  const endDate = plan.days[plan.days.length - 1]?.date;
  return {
    id: String(plan._id),
    weeks: plan.weeks,
    minutesPerDay: plan.minutesPerDay,
    goal: plan.goal,
    startDate: plan.startDate,
    endDate,
    finished: endDate ? today > endDate : false,
    focusTopics: plan.focusTopics || [],
    progress: { done, total: all.length, percent: all.length ? Math.round((done / all.length) * 100) : 0 },
    todayIndex,
    today: todayIndex >= 0 ? plan.days[todayIndex] : null,
    days: plan.days,
  };
}

export async function getPlan(userId, now = Date.now()) {
  return planView(await StudyPlan.findOne({ userId }).lean(), now);
}

export async function setTaskDone(userId, dayIndex, taskIndex, done, now = Date.now()) {
  const plan = await StudyPlan.findOne({ userId });
  if (!plan) throw new EngineError('NOT_FOUND', 'You have no study plan yet', 404);
  const task = plan.days[dayIndex]?.tasks?.[taskIndex];
  if (!task) throw new EngineError('NOT_FOUND', 'Task not found', 404);
  task.done = Boolean(done);
  task.doneAt = done ? new Date(now) : null;
  await plan.save();
  return planView(plan.toObject(), now);
}

export async function deletePlan(userId) {
  await StudyPlan.deleteOne({ userId });
}
