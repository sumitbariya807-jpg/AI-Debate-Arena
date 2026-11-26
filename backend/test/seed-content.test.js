// Guards the quality of the built-in content: every question is well formed,
// and every coding test's expected output matches a reference solution.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEED_QUESTIONS, SEED_CATEGORIES } from '../src/data/assessmentSeedData.js';
import { SEED_PROBLEMS } from '../src/data/codingSeedData.js';
import { REFERENCE_SOLUTIONS } from '../src/data/codingSeedMore.js';
import { outputsMatch } from '../src/services/coding.js';

// References for the first batch of problems
const FIRST_BATCH = {
  'sum-of-numbers': (i) => String(i.trim().split(/\s+/).slice(1).reduce((a, b) => a + Number(b), 0)),
  'reverse-words': (i) => i.split('\n')[0].trim().split(' ').reverse().join(' '),
  fizzbuzz: (i) => Array.from({ length: Number(i) }, (_, k) => ((k + 1) % 15 === 0 ? 'FizzBuzz' : (k + 1) % 3 === 0 ? 'Fizz' : (k + 1) % 5 === 0 ? 'Buzz' : String(k + 1))).join('\n'),
  'palindrome-check': (i) => {
    const s = i.split('\n')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    return s === [...s].reverse().join('') ? 'YES' : 'NO';
  },
  'balanced-brackets': (i) => {
    const st = [];
    const m = { ')': '(', ']': '[', '}': '{' };
    for (const c of (i.split('\n')[0] || '').trim()) {
      if ('([{'.includes(c)) st.push(c);
      else if (st.pop() !== m[c]) return 'NO';
    }
    return st.length ? 'NO' : 'YES';
  },
  'two-sum-indices': (i) => {
    const [h, b] = i.split('\n');
    const t = Number(h.trim().split(/\s+/)[1]);
    const a = b.trim().split(/\s+/).map(Number);
    const seen = new Map();
    for (let k = 0; k < a.length; k++) {
      if (seen.has(t - a[k])) return `${seen.get(t - a[k])} ${k}`;
      seen.set(a[k], k);
    }
    return '';
  },
  'max-subarray': (i) => {
    const a = i.trim().split(/\s+/).slice(1).map(Number);
    let best = a[0];
    let cur = 0;
    for (const x of a) {
      cur = Math.max(x, cur + x);
      best = Math.max(best, cur);
    }
    return String(best);
  },
  'word-frequency': (i) => {
    const c = new Map();
    for (const w of i.toLowerCase().match(/[a-z]+/g) || []) c.set(w, (c.get(w) || 0) + 1);
    const [w, n] = [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return `${w} ${n}`;
  },
};
const REFS = { ...FIRST_BATCH, ...REFERENCE_SOLUTIONS };

describe('seed content', () => {
  it('has unique, well-formed questions in known categories', () => {
    const cats = new Set(SEED_CATEGORIES.map((c) => c.key));
    const keys = new Set();
    for (const q of SEED_QUESTIONS) {
      assert.ok(!keys.has(q.key), `duplicate key ${q.key}`);
      keys.add(q.key);
      assert.ok(cats.has(q.category), `${q.key}: unknown category ${q.category}`);
      assert.ok(['easy', 'medium', 'hard'].includes(q.difficulty), `${q.key}: difficulty`);
      assert.ok(q.options.length >= 2 && q.options.length <= 6, `${q.key}: option count`);
      assert.equal(new Set(q.options).size, q.options.length, `${q.key}: duplicate options`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${q.key}: answer index`);
      assert.ok(q.text.length >= 5 && q.explanation?.length >= 3, `${q.key}: text/explanation`);
    }
    assert.ok(SEED_QUESTIONS.length >= 100, `only ${SEED_QUESTIONS.length} questions`);
    for (const c of cats) assert.ok(SEED_QUESTIONS.filter((q) => q.category === c).length >= 16, `${c} has too few questions`);
  });

  it('has coding tests whose expected output matches a reference solution', () => {
    const slugs = new Set();
    for (const p of SEED_PROBLEMS) {
      assert.ok(!slugs.has(p.slug), `duplicate slug ${p.slug}`);
      slugs.add(p.slug);
      assert.ok(p.tests.some((t) => !t.hidden), `${p.slug}: needs a visible sample`);
      assert.ok(p.tests.some((t) => t.hidden), `${p.slug}: needs a hidden test`);
      const ref = REFS[p.slug];
      assert.ok(ref, `${p.slug}: no reference solution`);
      p.tests.forEach((t, i) => assert.ok(outputsMatch(ref(t.input), t.expected), `${p.slug} test ${i + 1}: expected ${JSON.stringify(t.expected)}, reference gives ${JSON.stringify(ref(t.input))}`));
    }
    assert.ok(SEED_PROBLEMS.length >= 13);
  });
});
