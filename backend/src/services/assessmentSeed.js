// Loads starter assessment content into MongoDB. Idempotent: only inserts
// items that don't exist yet (by category key / question key / exam title /
// template role+category), so admin edits are never overwritten.
import { QuestionCategory, Question, ExamConfig, InterviewTemplate } from '../models/Assessment.js';
import { CodingProblem } from '../models/Coding.js';
import { Topic } from '../models/Topic.js';
import { STARTER_TOPICS } from '../../scripts/seed-topics.mjs';
import { SEED_PROBLEMS } from '../data/codingSeedData.js';
import { SEED_CATEGORIES, SEED_QUESTIONS, SEED_EXAMS, SEED_TEMPLATES } from '../data/assessmentSeedData.js';

async function upsertMissing(Model, items, keyOf) {
  let added = 0;
  for (const item of items) {
    const res = await Model.updateOne(keyOf(item), { $setOnInsert: item }, { upsert: true, runValidators: true });
    added += res.upsertedCount || 0;
  }
  return added;
}

export async function ensureAssessmentSeed() {
  const counts = {
    categories: await upsertMissing(QuestionCategory, SEED_CATEGORIES, (c) => ({ key: c.key })),
    questions: await upsertMissing(Question, SEED_QUESTIONS, (q) => ({ key: q.key })),
    exams: await upsertMissing(ExamConfig, SEED_EXAMS, (e) => ({ title: e.title })),
    templates: await upsertMissing(InterviewTemplate, SEED_TEMPLATES, (t) => ({ role: t.role, category: t.category })),
    codingProblems: await upsertMissing(CodingProblem, SEED_PROBLEMS, (p) => ({ slug: p.slug })),
    // Starter debate motions only on a brand-new database, so topics an
    // admin deleted on purpose don't come back
    topics: (await Topic.estimatedDocumentCount()) === 0 ? (await Topic.insertMany(STARTER_TOPICS)).length : 0,
  };
  return counts;
}
