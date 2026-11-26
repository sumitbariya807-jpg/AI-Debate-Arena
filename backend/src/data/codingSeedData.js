import { MORE_PROBLEMS } from './codingSeedMore.js';

// Starter coding problems. Every problem reads stdin and writes stdout, so
// any supported language works with the same tests.

const jsRead = `const lines = require('fs').readFileSync(0, 'utf8').split('\\n');\n`;
const pyRead = `import sys\nlines = sys.stdin.read().split('\\n')\n`;

export const SEED_PROBLEMS = [
  {
    slug: 'sum-of-numbers',
    title: 'Sum of numbers',
    difficulty: 'easy',
    topic: 'arrays',
    statement: 'Given a list of integers, print their sum.',
    inputFormat: 'Line 1: n. Line 2: n space-separated integers.',
    outputFormat: 'One integer: the sum.',
    starter: {
      javascript: `${jsRead}const n = Number(lines[0]);\nconst nums = lines[1].trim().split(/\\s+/).map(Number);\n// your code here\nconsole.log(0);\n`,
      python: `${pyRead}n = int(lines[0])\nnums = list(map(int, lines[1].split()))\n# your code here\nprint(0)\n`,
    },
    tests: [
      { input: '3\n1 2 3\n', expected: '6' },
      { input: '1\n-5\n', expected: '-5' },
      { input: '5\n10 -2 7 0 5\n', expected: '20', hidden: true },
      { input: '4\n1000000000 1000000000 1000000000 1000000000\n', expected: '4000000000', hidden: true },
    ],
    xp: 20,
  },
  {
    slug: 'reverse-words',
    title: 'Reverse the words',
    difficulty: 'easy',
    topic: 'strings',
    statement: 'Reverse the order of the words in a sentence. Words are separated by single spaces.',
    inputFormat: 'One line of text.',
    outputFormat: 'The words in reverse order, separated by single spaces.',
    starter: {
      javascript: `${jsRead}const s = lines[0];\n// your code here\nconsole.log(s);\n`,
      python: `${pyRead}s = lines[0]\n# your code here\nprint(s)\n`,
    },
    tests: [
      { input: 'the sky is blue\n', expected: 'blue is sky the' },
      { input: 'hello\n', expected: 'hello' },
      { input: 'a b c d e\n', expected: 'e d c b a', hidden: true },
    ],
    xp: 20,
  },
  {
    slug: 'fizzbuzz',
    title: 'FizzBuzz',
    difficulty: 'easy',
    topic: 'loops',
    statement: 'Print the numbers 1 to n, one per line. For multiples of 3 print "Fizz", for multiples of 5 print "Buzz", and for multiples of both print "FizzBuzz".',
    inputFormat: 'One integer n (1 ≤ n ≤ 1000).',
    outputFormat: 'n lines.',
    starter: {
      javascript: `${jsRead}const n = Number(lines[0]);\n// your code here\n`,
      python: `${pyRead}n = int(lines[0])\n# your code here\n`,
    },
    tests: [
      { input: '5\n', expected: '1\n2\nFizz\n4\nBuzz' },
      { input: '15\n', expected: '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz', hidden: true },
      { input: '1\n', expected: '1', hidden: true },
    ],
    xp: 20,
  },
  {
    slug: 'palindrome-check',
    title: 'Palindrome check',
    difficulty: 'easy',
    topic: 'strings',
    statement: 'A phrase is a palindrome if, after lower-casing and removing everything except letters and digits, it reads the same forwards and backwards. Print "YES" or "NO".',
    inputFormat: 'One line of text.',
    outputFormat: 'YES or NO.',
    starter: {
      javascript: `${jsRead}const s = lines[0];\n// your code here\nconsole.log('NO');\n`,
      python: `${pyRead}s = lines[0]\n# your code here\nprint('NO')\n`,
    },
    tests: [
      { input: 'A man, a plan, a canal: Panama\n', expected: 'YES' },
      { input: 'race a car\n', expected: 'NO' },
      { input: 'No lemon, no melon\n', expected: 'YES', hidden: true },
      { input: '0P\n', expected: 'NO', hidden: true },
    ],
    xp: 25,
  },
  {
    slug: 'balanced-brackets',
    title: 'Balanced brackets',
    difficulty: 'medium',
    topic: 'stacks',
    statement: 'Given a string of the characters ()[]{} decide whether every bracket is closed by the same type in the right order. Print "YES" or "NO".',
    inputFormat: 'One line containing only ()[]{} characters (may be empty).',
    outputFormat: 'YES or NO.',
    starter: {
      javascript: `${jsRead}const s = lines[0] || '';\n// your code here\nconsole.log('NO');\n`,
      python: `${pyRead}s = lines[0] if lines else ''\n# your code here\nprint('NO')\n`,
    },
    tests: [
      { input: '()[]{}\n', expected: 'YES' },
      { input: '(]\n', expected: 'NO' },
      { input: '{[()()]}\n', expected: 'YES', hidden: true },
      { input: '((\n', expected: 'NO', hidden: true },
      { input: '\n', expected: 'YES', hidden: true },
    ],
    xp: 30,
  },
  {
    slug: 'two-sum-indices',
    title: 'Two sum',
    difficulty: 'medium',
    topic: 'hashing',
    statement: 'Find the two distinct positions i < j whose values add up to the target. Exactly one answer exists. Print the 0-based indices i and j separated by a space.',
    inputFormat: 'Line 1: n and target. Line 2: n integers.',
    outputFormat: 'Two integers i j.',
    starter: {
      javascript: `${jsRead}const [n, target] = lines[0].trim().split(/\\s+/).map(Number);\nconst nums = lines[1].trim().split(/\\s+/).map(Number);\n// your code here\n`,
      python: `${pyRead}n, target = map(int, lines[0].split())\nnums = list(map(int, lines[1].split()))\n# your code here\n`,
    },
    tests: [
      { input: '4 9\n2 7 11 15\n', expected: '0 1' },
      { input: '3 6\n3 2 4\n', expected: '1 2' },
      { input: '2 6\n3 3\n', expected: '0 1', hidden: true },
      { input: '6 0\n-3 4 3 90 1 2\n', expected: '0 2', hidden: true },
    ],
    xp: 30,
  },
  {
    slug: 'max-subarray',
    title: 'Maximum subarray sum',
    difficulty: 'medium',
    topic: 'dynamic programming',
    statement: 'Print the largest sum of any non-empty contiguous subarray.',
    inputFormat: 'Line 1: n (1 ≤ n ≤ 100000). Line 2: n integers.',
    outputFormat: 'One integer.',
    starter: {
      javascript: `${jsRead}const n = Number(lines[0]);\nconst a = lines[1].trim().split(/\\s+/).map(Number);\n// your code here\n`,
      python: `${pyRead}n = int(lines[0])\na = list(map(int, lines[1].split()))\n# your code here\n`,
    },
    tests: [
      { input: '9\n-2 1 -3 4 -1 2 1 -5 4\n', expected: '6' },
      { input: '1\n-7\n', expected: '-7' },
      { input: '5\n5 4 -1 7 8\n', expected: '23', hidden: true },
      { input: '3\n-3 -1 -2\n', expected: '-1', hidden: true },
    ],
    xp: 35,
  },
  {
    slug: 'word-frequency',
    title: 'Most frequent word',
    difficulty: 'hard',
    topic: 'hashing',
    statement: 'Print the word that appears most often (case-insensitive, words are runs of letters). If several tie, print the one that comes first alphabetically. Print it in lower case followed by a space and its count.',
    inputFormat: 'One or more lines of text.',
    outputFormat: 'word count',
    starter: {
      javascript: `const text = require('fs').readFileSync(0, 'utf8');\n// your code here\n`,
      python: `import sys\ntext = sys.stdin.read()\n# your code here\n`,
    },
    tests: [
      { input: 'the cat and the hat\n', expected: 'the 2' },
      { input: 'B a b A\n', expected: 'a 2' },
      { input: 'Hello, world! Hello again.\nWorld, hello.\n', expected: 'hello 3', hidden: true },
    ],
    xp: 40,
  },
  ...MORE_PROBLEMS,
];
