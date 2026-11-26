// Second batch of coding problems. Expected outputs are checked against
// reference solutions by test/seed-content.test.js.

export const MORE_PROBLEMS = [
  {
    slug: 'second-largest',
    title: 'Second largest',
    difficulty: 'easy',
    topic: 'arrays',
    statement: 'Print the second largest distinct value in the list. If there is no such value, print -1.',
    inputFormat: 'Line 1: n (1 ≤ n ≤ 100000). Line 2: n integers.',
    outputFormat: 'One integer.',
    tests: [
      { input: '5\n4 1 9 7 9\n', expected: '7' },
      { input: '3\n5 5 5\n', expected: '-1' },
      { input: '1\n42\n', expected: '-1', hidden: true },
      { input: '6\n-3 -1 -7 -1 -2 -9\n', expected: '-2', hidden: true },
    ],
    xp: 20,
  },
  {
    slug: 'anagram-check',
    title: 'Anagram check',
    difficulty: 'easy',
    topic: 'strings',
    statement: 'Two words are anagrams if they use exactly the same letters the same number of times (ignore case). Print "YES" or "NO".',
    inputFormat: 'Two lines, one word each.',
    outputFormat: 'YES or NO.',
    tests: [
      { input: 'listen\nsilent\n', expected: 'YES' },
      { input: 'hello\nworld\n', expected: 'NO' },
      { input: 'Dusty\nStudy\n', expected: 'YES', hidden: true },
      { input: 'aab\nabb\n', expected: 'NO', hidden: true },
    ],
    xp: 20,
  },
  {
    slug: 'binary-search',
    title: 'Binary search',
    difficulty: 'medium',
    topic: 'searching',
    statement: 'The list is sorted in increasing order with distinct values. Print the 0-based position of the target, or -1 if it is missing. Aim for O(log n).',
    inputFormat: 'Line 1: n and target. Line 2: n sorted integers.',
    outputFormat: 'One integer.',
    tests: [
      { input: '6 9\n-1 0 3 5 9 12\n', expected: '4' },
      { input: '6 2\n-1 0 3 5 9 12\n', expected: '-1' },
      { input: '1 5\n5\n', expected: '0', hidden: true },
      { input: '5 1\n1 2 3 4 5\n', expected: '0', hidden: true },
      { input: '5 5\n1 2 3 4 5\n', expected: '4', hidden: true },
    ],
    xp: 30,
  },
  {
    slug: 'count-primes',
    title: 'Count primes',
    difficulty: 'medium',
    topic: 'math',
    statement: 'Print how many prime numbers are less than or equal to n. n can be up to 1,000,000, so a simple trial-division loop may be too slow — try the Sieve of Eratosthenes.',
    inputFormat: 'One integer n (0 ≤ n ≤ 1000000).',
    outputFormat: 'One integer.',
    tests: [
      { input: '10\n', expected: '4' },
      { input: '1\n', expected: '0' },
      { input: '100\n', expected: '25', hidden: true },
      { input: '1000000\n', expected: '78498', hidden: true },
    ],
    xp: 35,
  },
  {
    slug: 'longest-unique-substring',
    title: 'Longest substring without repeats',
    difficulty: 'hard',
    topic: 'sliding window',
    statement: 'Print the length of the longest substring that has no repeated characters.',
    inputFormat: 'One line of lowercase letters (may be empty, up to 100000 characters).',
    outputFormat: 'One integer.',
    tests: [
      { input: 'abcabcbb\n', expected: '3' },
      { input: 'bbbbb\n', expected: '1' },
      { input: 'pwwkew\n', expected: '3', hidden: true },
      { input: '\n', expected: '0', hidden: true },
      { input: 'abcdefghijklmnopqrstuvwxyz\n', expected: '26', hidden: true },
    ],
    xp: 45,
  },
];

// Reference solutions (JavaScript) used only by the content test
export const REFERENCE_SOLUTIONS = {
  'second-largest': (input) => {
    const a = input.trim().split(/\s+/).slice(1).map(Number);
    const d = [...new Set(a)].sort((x, y) => y - x);
    return String(d.length > 1 ? d[1] : -1);
  },
  'anagram-check': (input) => {
    const [x = '', y = ''] = input.split('\n').map((s) => s.trim().toLowerCase());
    const norm = (s) => [...s].sort().join('');
    return norm(x) === norm(y) ? 'YES' : 'NO';
  },
  'binary-search': (input) => {
    const [head, body = ''] = input.split('\n');
    const [, target] = head.trim().split(/\s+/).map(Number);
    return String(body.trim().split(/\s+/).map(Number).indexOf(target));
  },
  'count-primes': (input) => {
    const n = Number(input.trim());
    if (n < 2) return '0';
    const s = new Uint8Array(n + 1);
    let c = 0;
    for (let i = 2; i <= n; i++) {
      if (s[i]) continue;
      c++;
      for (let j = i * i; j <= n; j += i) s[j] = 1;
    }
    return String(c);
  },
  'longest-unique-substring': (input) => {
    const s = (input.split('\n')[0] || '').trim();
    const last = new Map();
    let best = 0;
    let start = 0;
    for (let i = 0; i < s.length; i++) {
      if (last.has(s[i]) && last.get(s[i]) >= start) start = last.get(s[i]) + 1;
      last.set(s[i], i);
      best = Math.max(best, i - start + 1);
    }
    return String(best);
  },
};
