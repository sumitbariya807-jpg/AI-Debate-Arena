// Seeds a starter set of debate topics into MongoDB.
// Idempotent: a topic is only inserted if no topic with the same title
// (case-insensitive) exists, so admin edits are never overwritten.
//
// Usage (from backend/):
//   npm run seed:topics            # insert missing topics
//   npm run seed:topics -- --dry-run   # show what would be inserted
import '../src/config/env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Topic, findTopicByTitle } from '../src/models/Topic.js';

export const STARTER_TOPICS = [
  {
    category: 'Technology',
    title: 'Should AI assistants be mandatory in software teams?',
    description: 'Consider productivity, code quality, security and the effect on how junior developers learn.',
  },
  {
    category: 'Technology',
    title: 'Should social media platforms verify the identity of every user?',
    description: 'Weigh reduced harassment and bots against privacy, anonymity for vulnerable people, and data risks.',
  },
  {
    category: 'Technology',
    title: 'Should governments regulate advanced AI models before release?',
    description: 'Think about safety testing, innovation speed, open-source models and international competition.',
  },
  {
    category: 'Education',
    title: 'Should coding be compulsory in the high school curriculum?',
    description: 'Consider career readiness, logical thinking, teacher availability and what other subjects would lose time.',
  },
  {
    category: 'Education',
    title: 'Should university education be free for all students?',
    description: 'Weigh access and social mobility against funding, course quality and graduate unemployment.',
  },
  {
    category: 'Education',
    title: 'Should exams be replaced by continuous assessment?',
    description: 'Consider stress, fairness, cheating, teacher workload and how well each method measures learning.',
  },
  {
    category: 'Business',
    title: 'Is remote work better than working from an office?',
    description: 'Consider productivity, collaboration, commuting, company culture and employee wellbeing.',
  },
  {
    category: 'Business',
    title: 'Should companies adopt a four-day work week?',
    description: 'Weigh productivity and wellbeing evidence against customer coverage, costs and industry differences.',
  },
  {
    category: 'Business',
    title: 'Do startups create more value than large corporations?',
    description: 'Think about innovation, job security, scale, risk and long-term economic impact.',
  },
  {
    category: 'Social Issues',
    title: 'Should voting be compulsory?',
    description: 'Consider democratic legitimacy, personal freedom, informed voting and how compulsory voting works in practice.',
  },
  {
    category: 'Social Issues',
    title: 'Should children under 16 be banned from social media?',
    description: 'Weigh mental health and safety concerns against social connection, enforcement and parental responsibility.',
  },
  {
    category: 'Social Issues',
    title: 'Is a universal basic income a good idea?',
    description: 'Consider poverty reduction, automation, work incentives, inflation and how it would be funded.',
  },
  {
    category: 'Environment',
    title: 'Should single-use plastics be banned completely?',
    description: 'Weigh pollution reduction against cost, hygiene uses, alternatives and effects on small businesses.',
  },
  {
    category: 'Environment',
    title: 'Is nuclear power essential to fight climate change?',
    description: 'Consider emissions, safety, waste, cost, build times and the growth of renewables.',
  },
  {
    category: 'Environment',
    title: 'Should private cars be banned from city centres?',
    description: 'Think about air quality, congestion, accessibility, local businesses and public transport capacity.',
  },
];

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Missing MONGODB_URI (set it in the project-root .env)');
    process.exit(1);
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  let inserted = 0;
  let skipped = 0;
  try {
    for (const t of STARTER_TOPICS) {
      if (await findTopicByTitle(t.title)) {
        skipped++;
        continue;
      }
      if (!dryRun) await Topic.create(t);
      inserted++;
      console.log(`${dryRun ? 'would add' : 'added'}: [${t.category}] ${t.title}`);
    }
    console.log(`\n${dryRun ? 'Dry run: ' : ''}${inserted} ${dryRun ? 'to add' : 'added'}, ${skipped} already present.`);
  } finally {
    await mongoose.disconnect();
  }
}

// Run only when executed directly (allows importing STARTER_TOPICS in tests)
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error('Seeding failed:', err?.code || err?.name || 'error', '-', String(err?.message || '').replace(process.env.MONGODB_URI || '\u0000', '<uri>'));
    process.exit(1);
  });
}
