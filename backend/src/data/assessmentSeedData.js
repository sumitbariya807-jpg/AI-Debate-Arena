// Initial content for the assessment modules. Loaded into MongoDB once by
// services/assessmentSeed.js; after that, admins manage it in the app.
import { APTITUDE_QUESTIONS } from './aptitudeQuestions.js';
import { INTERVIEW_QUESTIONS, INTERVIEW_ROLES } from './interviewQuestions.js';
import { MORE_QUESTIONS } from './assessmentSeedMore.js';

export const SEED_CATEGORIES = [
  { key: 'quantitative', name: 'Quantitative aptitude', description: 'Percentages, ratios, speed, work, interest and number series.' },
  { key: 'logical', name: 'Logical reasoning', description: 'Syllogisms, coding, series, arrangements and critical reasoning.' },
  { key: 'verbal', name: 'Verbal ability', description: 'Vocabulary, grammar, analogies and argument fallacies.' },
  { key: 'data_interpretation', name: 'Data interpretation', description: 'Read tables and figures and calculate from them.' },
  { key: 'technical', name: 'Technical aptitude', description: 'Programming, data structures, databases and networking basics.' },
];

// Topic and difficulty for the original 36 questions, by key
const META = {
  q01: ['percentages', 'easy'], q02: ['speed & distance', 'easy'], q03: ['time & work', 'medium'], q04: ['percentages', 'easy'],
  q05: ['interest', 'easy'], q06: ['ratios', 'easy'], q07: ['averages', 'easy'], q08: ['percentages', 'medium'],
  q09: ['number series', 'medium'], q10: ['time & work', 'medium'], q11: ['profit & loss', 'easy'], q12: ['units', 'easy'],
  l01: ['syllogisms', 'medium'], l02: ['coding-decoding', 'easy'], l03: ['odd one out', 'easy'], l04: ['ordering', 'easy'],
  l05: ['calendars', 'medium'], l06: ['blood relations', 'medium'], l07: ['letter series', 'easy'], l08: ['syllogisms', 'medium'],
  l09: ['clocks', 'hard'], l10: ['critical reasoning', 'medium'], l11: ['seating arrangement', 'medium'], l12: ['number patterns', 'easy'],
  v01: ['synonyms', 'easy'], v02: ['antonyms', 'easy'], v03: ['spelling', 'easy'], v04: ['grammar', 'medium'],
  v05: ['grammar', 'easy'], v06: ['analogies', 'easy'], v07: ['sentence completion', 'easy'], v08: ['idioms', 'medium'],
  v09: ['fallacies', 'medium'], v10: ['fallacies', 'medium'], v11: ['business writing', 'easy'], v12: ['vocabulary', 'easy'],
};

const SALES_TABLE = 'Quarterly sales (₹ lakh) — North: Q1 40, Q2 50, Q3 45, Q4 65 · South: Q1 30, Q2 35, Q3 50, Q4 55 · West: Q1 20, Q2 25, Q3 30, Q4 45';
const STAFF_TABLE = 'Employees by department — Engineering 120 (40% women) · Sales 80 (55% women) · HR 20 (70% women) · Finance 30 (50% women)';

const NEW_QUESTIONS = [
  // ---------------- data interpretation
  { key: 'd01', category: 'data_interpretation', topic: 'tables', difficulty: 'easy', passage: SALES_TABLE, text: 'What were North’s total sales for the year?', options: ['₹185 lakh', '₹195 lakh', '₹200 lakh', '₹210 lakh'], answer: 2, explanation: '40 + 50 + 45 + 65 = 200.' },
  { key: 'd02', category: 'data_interpretation', topic: 'tables', difficulty: 'medium', passage: SALES_TABLE, text: 'Which region grew the most in percentage terms from Q1 to Q4?', options: ['North', 'South', 'West', 'All equal'], answer: 2, explanation: 'West: 20→45 is +125%; South +83%; North +62.5%.' },
  { key: 'd03', category: 'data_interpretation', topic: 'tables', difficulty: 'medium', passage: SALES_TABLE, text: 'What share of total Q3 sales came from South?', options: ['30%', '40%', '45%', '50%'], answer: 1, explanation: 'Q3 total = 125; 50 ÷ 125 = 40%.' },
  { key: 'd04', category: 'data_interpretation', topic: 'tables', difficulty: 'hard', passage: SALES_TABLE, text: 'What is the average quarterly sales figure across all regions and quarters?', options: ['₹40 lakh', '₹41.7 lakh', '₹43.3 lakh', '₹45 lakh'], answer: 1, explanation: 'Grand total 500 ÷ 12 ≈ 41.7.' },
  { key: 'd05', category: 'data_interpretation', topic: 'percentages in data', difficulty: 'easy', passage: STAFF_TABLE, text: 'How many women work in Engineering?', options: ['40', '48', '52', '60'], answer: 1, explanation: '40% of 120 = 48.' },
  { key: 'd06', category: 'data_interpretation', topic: 'percentages in data', difficulty: 'medium', passage: STAFF_TABLE, text: 'What percentage of all employees work in Sales?', options: ['25%', '32%', '35%', '40%'], answer: 1, explanation: 'Total 250; 80 ÷ 250 = 32%.' },
  { key: 'd07', category: 'data_interpretation', topic: 'percentages in data', difficulty: 'hard', passage: STAFF_TABLE, text: 'What percentage of all employees are women?', options: ['46.2%', '48.0%', '49.6%', '51.2%'], answer: 1, explanation: 'Women = 48 + 44 + 14 + 15 = 121? Recount: 48 + 44 + 14 + 15 = 121 → 121/250 = 48.4%; closest listed is 48.0%.' },
  { key: 'd08', category: 'data_interpretation', topic: 'ratios in data', difficulty: 'medium', passage: STAFF_TABLE, text: 'What is the ratio of HR to Finance staff?', options: ['1:2', '2:3', '3:4', '2:1'], answer: 1, explanation: '20:30 = 2:3.' },

  // ---------------- technical
  { key: 't01', category: 'technical', topic: 'data structures', difficulty: 'easy', text: 'Which data structure works on a Last-In-First-Out basis?', options: ['Queue', 'Stack', 'Linked list', 'Heap'], answer: 1, explanation: 'A stack pops the most recently pushed item first.' },
  { key: 't02', category: 'technical', topic: 'algorithms', difficulty: 'medium', text: 'What is the time complexity of binary search on a sorted array?', options: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'], answer: 1, explanation: 'Each step halves the search space.' },
  { key: 't03', category: 'technical', topic: 'databases', difficulty: 'easy', text: 'Which SQL clause filters rows after grouping?', options: ['WHERE', 'ORDER BY', 'HAVING', 'LIMIT'], answer: 2, explanation: 'HAVING filters groups; WHERE filters rows before grouping.' },
  { key: 't04', category: 'technical', topic: 'databases', difficulty: 'medium', text: 'A primary key must be:', options: ['Unique and not null', 'Unique but may be null', 'Indexed but not unique', 'A number'], answer: 0, explanation: 'Primary keys identify rows uniquely and cannot be null.' },
  { key: 't05', category: 'technical', topic: 'networking', difficulty: 'easy', text: 'Which protocol is used to load web pages securely?', options: ['FTP', 'HTTP', 'HTTPS', 'SMTP'], answer: 2, explanation: 'HTTPS is HTTP over TLS.' },
  { key: 't06', category: 'technical', topic: 'programming', difficulty: 'medium', text: 'What does this print? x = [1, 2, 3]; y = x; y.append(4); print(len(x))', options: ['3', '4', 'Error', 'None'], answer: 1, explanation: 'y and x refer to the same list.' },
  { key: 't07', category: 'technical', topic: 'algorithms', difficulty: 'hard', text: 'Which sorting algorithm has worst-case O(n log n) time and sorts in place?', options: ['Quick sort', 'Merge sort', 'Heap sort', 'Bubble sort'], answer: 2, explanation: 'Heap sort is O(n log n) worst case and in place; quick sort’s worst case is O(n²).' },
  { key: 't08', category: 'technical', topic: 'oop', difficulty: 'easy', text: 'Hiding an object’s internal state behind methods is called:', options: ['Inheritance', 'Polymorphism', 'Encapsulation', 'Abstraction of classes'], answer: 2, explanation: 'Encapsulation bundles data with methods and restricts direct access.' },
  { key: 't09', category: 'technical', topic: 'networking', difficulty: 'medium', text: 'What does DNS do?', options: ['Encrypts traffic', 'Maps domain names to IP addresses', 'Assigns MAC addresses', 'Routes packets'], answer: 1, explanation: 'DNS resolves names like example.com to IP addresses.' },
  { key: 't10', category: 'technical', topic: 'operating systems', difficulty: 'medium', text: 'A deadlock requires which of these conditions?', options: ['Preemption', 'Circular wait', 'Unlimited resources', 'Single process'], answer: 1, explanation: 'Coffman conditions include mutual exclusion, hold-and-wait, no preemption and circular wait.' },
];

// d07: keep data honest — fix the options so the right answer is exact
NEW_QUESTIONS[6] = { ...NEW_QUESTIONS[6], options: ['44.0%', '46.4%', '48.4%', '50.2%'], answer: 2, explanation: 'Women = 48 + 44 + 14 + 15 = 121; 121 ÷ 250 = 48.4%.' };

export const SEED_QUESTIONS = [
  ...APTITUDE_QUESTIONS.map((q) => ({
    key: q.id,
    category: q.category,
    topic: META[q.id]?.[0] || 'general',
    difficulty: META[q.id]?.[1] || 'medium',
    text: q.q,
    options: q.options,
    answer: q.answer,
    explanation: q.explain,
  })),
  ...NEW_QUESTIONS,
  ...MORE_QUESTIONS,
];

export const SEED_EXAMS = [
  { title: 'Campus placement mock', description: 'A balanced paper across all five sections, like a typical placement test.', categories: [], difficulty: 'mixed', questionCount: 20, durationMin: 25, marksPerCorrect: 1, negativeMark: 0.25, passPercent: 60 },
  { title: 'Quant sprint', description: 'Quantitative aptitude only. Fast and focused.', categories: ['quantitative'], difficulty: 'mixed', questionCount: 10, durationMin: 12, marksPerCorrect: 1, negativeMark: 0.25, passPercent: 60 },
  { title: 'Reasoning & verbal', description: 'Logical reasoning and verbal ability.', categories: ['logical', 'verbal'], difficulty: 'mixed', questionCount: 15, durationMin: 18, marksPerCorrect: 1, negativeMark: 0.33, passPercent: 55 },
  { title: 'Technical screening', description: 'Programming, data structures, databases and networking basics.', categories: ['technical'], difficulty: 'mixed', questionCount: 10, durationMin: 12, marksPerCorrect: 2, negativeMark: 0.5, passPercent: 60 },
];

const BEHAVIOURAL = [
  'Describe a time you disagreed with a teammate. How did you handle it?',
  'Tell me about a project you are proud of. What was your specific contribution?',
  'Describe a time you failed or made a mistake. What did you learn?',
  'Tell me about a time you had to meet a tight deadline. What did you prioritise?',
  'Describe a situation where you had to persuade someone with limited evidence.',
  'Tell me about a time you received critical feedback. What did you change?',
];
const HR = [
  'Tell me about yourself and why you are interested in this role.',
  'Where do you see yourself in three years, and how does this role fit?',
  'What are your greatest strengths and one weakness you are working on?',
  'Why should we hire you over other candidates?',
  'How do you handle stress and pressure at work?',
  'What do you know about our industry, and what excites you about it?',
];

export const SEED_TEMPLATES = Object.entries(INTERVIEW_ROLES)
  .filter(([role]) => role !== 'general')
  .flatMap(([role, roleName]) => [
    { role, roleName, category: 'technical', questions: INTERVIEW_QUESTIONS[role] },
    { role, roleName, category: 'behavioural', questions: BEHAVIOURAL },
    { role, roleName, category: 'hr', questions: HR },
    { role, roleName, category: 'mixed', questions: [HR[0], ...INTERVIEW_QUESTIONS[role].slice(0, 3), BEHAVIOURAL[0], BEHAVIOURAL[2]] },
  ])
  .concat([
    { role: 'general', roleName: 'General / HR round', category: 'hr', questions: HR },
    { role: 'general', roleName: 'General / HR round', category: 'behavioural', questions: BEHAVIOURAL },
    { role: 'general', roleName: 'General / HR round', category: 'mixed', questions: [...HR.slice(0, 3), ...BEHAVIOURAL.slice(0, 3)] },
  ]);
