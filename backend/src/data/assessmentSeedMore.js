// Second batch of seed questions (8–10 per section). Every answer was worked
// out by hand; explanations show the working.

const EXAM_TABLE = 'Students passing a certification, by year — 2021: 120 of 200 · 2022: 150 of 240 · 2023: 180 of 250 · 2024: 210 of 300';
const BUDGET_TABLE = 'Monthly household budget of ₹50,000 — Rent 30% · Food 20% · Transport 10% · Savings 25% · Other 15%';

const q = (key, category, topic, difficulty, text, options, answer, explanation, passage = '') => ({ key, category, topic, difficulty, text, options, answer, explanation, passage });

export const MORE_QUESTIONS = [
  // ---------------- quantitative
  q('q13', 'quantitative', 'interest', 'medium', 'A sum doubles in 8 years at simple interest. What is the rate per year?', ['10%', '12.5%', '8%', '15%'], 1, 'Interest = principal in 8 years, so rate = 100% ÷ 8 = 12.5%.'),
  q('q14', 'quantitative', 'speed & distance', 'medium', 'A car goes 60 km at 30 km/h and returns at 60 km/h. What is its average speed for the round trip?', ['40 km/h', '45 km/h', '42 km/h', '50 km/h'], 0, 'Time = 2 h + 1 h = 3 h for 120 km → 40 km/h. (Not the simple average of 45.)'),
  q('q15', 'quantitative', 'ages', 'medium', 'A father is three times as old as his son. In 10 years he will be twice as old. How old is the son now?', ['8', '10', '12', '15'], 1, 'F = 3S and 3S + 10 = 2(S + 10) → S = 10.'),
  q('q16', 'quantitative', 'lcm & hcf', 'easy', 'What is the LCM of 12, 18 and 30?', ['90', '120', '180', '360'], 2, '12 = 2²·3, 18 = 2·3², 30 = 2·3·5 → 2²·3²·5 = 180.'),
  q('q17', 'quantitative', 'lcm & hcf', 'easy', 'What is the HCF of 84 and 126?', ['14', '21', '42', '63'], 2, '84 = 2²·3·7, 126 = 2·3²·7 → 2·3·7 = 42.'),
  q('q18', 'quantitative', 'mixtures', 'medium', '20 litres of a mixture has milk and water in the ratio 3:1. How much water must be added to make the ratio 3:2?', ['3 L', '4 L', '5 L', '6 L'], 2, 'Milk 15 L, water 5 L. For 3:2 water must be 10 L, so add 5 L.'),
  q('q19', 'quantitative', 'interest', 'medium', 'What is the compound interest on ₹10,000 at 10% per year for 2 years (compounded yearly)?', ['₹2,000', '₹2,100', '₹2,200', '₹2,010'], 1, '10,000 × 1.1² = 12,100, so interest = 2,100.'),
  q('q20', 'quantitative', 'boats & streams', 'medium', 'A boat goes 18 km/h downstream and 12 km/h upstream. What is the speed of the stream?', ['2 km/h', '3 km/h', '5 km/h', '6 km/h'], 1, 'Stream = (18 − 12) ÷ 2 = 3 km/h.'),
  q('q21', 'quantitative', 'probability', 'medium', 'Two fair dice are thrown. What is the probability that the total is 7?', ['1/12', '1/9', '1/6', '1/4'], 2, '6 of the 36 outcomes sum to 7: 6/36 = 1/6.'),
  q('q22', 'quantitative', 'permutations', 'hard', 'In how many different ways can the letters of LEVEL be arranged?', ['30', '60', '120', '20'], 0, '5 letters with L and E each repeated twice: 5! ÷ (2!·2!) = 30.'),

  // ---------------- logical
  q('l13', 'logical', 'coding-decoding', 'easy', 'If PEN is written as 16 5 14 (letter positions), how is INK written?', ['9 14 11', '9 13 11', '8 14 11', '9 14 12'], 0, 'I = 9, N = 14, K = 11.'),
  q('l14', 'logical', 'directions', 'easy', 'Asha walks 5 km north, turns right and walks 3 km, then turns right and walks 5 km. Where is she from the start?', ['3 km east', '3 km west', '5 km north', '8 km east'], 0, 'North 5, east 3, south 5: she ends 3 km east of the start.'),
  q('l15', 'logical', 'number series', 'easy', 'Next in the series: 2, 6, 12, 20, 30, …', ['36', '40', '42', '44'], 2, 'n(n + 1): 1·2, 2·3, …, 6·7 = 42.'),
  q('l16', 'logical', 'calendars', 'medium', '1 January 2025 is a Wednesday. What day is 1 January 2026?', ['Wednesday', 'Thursday', 'Friday', 'Tuesday'], 1, '2025 is not a leap year: 365 days = 52 weeks + 1 day → Thursday.'),
  q('l17', 'logical', 'blood relations', 'medium', 'A is B’s sister. C is B’s mother. D is C’s father. How is A related to D?', ['Daughter', 'Granddaughter', 'Niece', 'Sister'], 1, 'A is C’s daughter and C is D’s daughter, so A is D’s granddaughter.'),
  q('l18', 'logical', 'syllogisms', 'easy', 'All pens are tools. All tools are useful. Which must be true?', ['All pens are useful', 'All useful things are pens', 'Some tools are not pens', 'No tool is a pen'], 0, 'Pens ⊂ tools ⊂ useful things.'),
  q('l19', 'logical', 'odd one out', 'easy', 'Find the odd one out: Triangle, Square, Pentagon, Cube', ['Triangle', 'Square', 'Pentagon', 'Cube'], 3, 'A cube is three-dimensional; the others are flat shapes.'),
  q('l20', 'logical', 'clocks', 'hard', 'How many times do the hour and minute hands coincide in 12 hours?', ['10', '11', '12', '24'], 1, 'The minute hand gains a full lap 11 times in 12 hours (every 65 5/11 minutes).'),
  q('l21', 'logical', 'ranking', 'easy', 'Ravi is 7th from the top and 14th from the bottom of his class. How many students are there?', ['19', '20', '21', '22'], 1, '7 + 14 − 1 = 20.'),
  q('l22', 'logical', 'letter series', 'medium', 'Next in the series: B, D, G, K, P, …', ['U', 'V', 'W', 'T'], 1, 'Gaps grow by one: +2, +3, +4, +5, +6 → P + 6 = V.'),

  // ---------------- verbal
  q('v13', 'verbal', 'synonyms', 'easy', 'Choose the synonym of "meticulous".', ['Careless', 'Careful', 'Quick', 'Bold'], 1, 'Meticulous means showing great attention to detail.'),
  q('v14', 'verbal', 'antonyms', 'easy', 'Choose the antonym of "benevolent".', ['Kind', 'Generous', 'Malevolent', 'Lenient'], 2, 'Benevolent means well-meaning; malevolent means wishing harm.'),
  q('v15', 'verbal', 'grammar', 'hard', 'Fill the blank: "She is one of those people who ___ always on time."', ['is', 'are', 'was', 'be'], 1, '"Who" refers to "people" (plural), so the verb is "are".'),
  q('v16', 'verbal', 'grammar', 'easy', 'Fill the blank: "He has been working here ___ 2019."', ['for', 'from', 'since', 'by'], 2, 'Use "since" with a point in time and the present perfect.'),
  q('v17', 'verbal', 'idioms', 'easy', 'What does "break the ice" mean?', ['Start a conversation in an awkward situation', 'Damage something fragile', 'Cancel a plan', 'Lose your temper'], 0, 'It means easing tension so people start talking.'),
  q('v18', 'verbal', 'one-word substitution', 'easy', 'One word for "a person who speaks two languages fluently":', ['Bilingual', 'Polyglot', 'Linguist', 'Translator'], 0, 'Bilingual = two languages; a polyglot speaks many.'),
  q('v19', 'verbal', 'grammar', 'medium', 'Which sentence is correct?', ['I have lesser books than you.', 'I have fewer books than you.', 'I have less books than you.', 'I have few books than you.'], 1, '"Fewer" is used with countable nouns such as books.'),
  q('v20', 'verbal', 'analogies', 'easy', 'Doctor is to Hospital as Teacher is to:', ['Student', 'School', 'Book', 'Chalk'], 1, 'The place where each works.'),
  q('v21', 'verbal', 'fallacies', 'medium', '"If we let students retake one exam, soon they will want to retake every exam and grades will mean nothing." Which fallacy is this?', ['Straw man', 'Slippery slope', 'Red herring', 'Bandwagon'], 1, 'It assumes one step inevitably leads to an extreme outcome.'),
  q('v22', 'verbal', 'vocabulary', 'easy', 'What does "ubiquitous" mean?', ['Rare', 'Found everywhere', 'Unique', 'Ancient'], 1, 'Ubiquitous means present everywhere.'),

  // ---------------- data interpretation
  q('d09', 'data_interpretation', 'rates in data', 'medium', 'Which year had the highest pass rate?', ['2021', '2022', '2023', '2024'], 2, 'Pass rates: 60%, 62.5%, 72%, 70%. 2023 is highest.', EXAM_TABLE),
  q('d10', 'data_interpretation', 'rates in data', 'easy', 'What was the pass rate in 2022?', ['60%', '62.5%', '65%', '67.5%'], 1, '150 ÷ 240 = 0.625.', EXAM_TABLE),
  q('d11', 'data_interpretation', 'tables', 'easy', 'How many students passed in total over the four years?', ['640', '660', '680', '700'], 1, '120 + 150 + 180 + 210 = 660.', EXAM_TABLE),
  q('d12', 'data_interpretation', 'growth', 'medium', 'By what percentage did the number of candidates grow from 2021 to 2024?', ['33.3%', '40%', '50%', '60%'], 2, '200 → 300 is an increase of 100, i.e. 50%.', EXAM_TABLE),
  q('d13', 'data_interpretation', 'rates in data', 'hard', 'What was the overall pass rate across all four years?', ['64.0%', '66.7%', '68.2%', '70.0%'], 1, 'Passed 660 of 990 candidates = 66.7%.', EXAM_TABLE),
  q('d14', 'data_interpretation', 'percentages in data', 'easy', 'How much is spent on food each month?', ['₹8,000', '₹10,000', '₹12,000', '₹15,000'], 1, '20% of 50,000 = 10,000.', BUDGET_TABLE),
  q('d15', 'data_interpretation', 'percentages in data', 'hard', 'Rent rises by ₹3,000 and the extra is taken from savings. What percentage of the budget is now saved?', ['19%', '20%', '22%', '25%'], 0, 'Savings: 12,500 − 3,000 = 9,500; 9,500 ÷ 50,000 = 19%.', BUDGET_TABLE),
  q('d16', 'data_interpretation', 'ratios in data', 'medium', 'What is the ratio of transport spending to savings?', ['2:5', '1:2', '2:3', '5:2'], 0, '10% : 25% = 2 : 5.', BUDGET_TABLE),

  // ---------------- technical
  q('t11', 'technical', 'algorithms', 'easy', 'Which data structure does breadth-first search use?', ['Stack', 'Queue', 'Heap', 'Hash table'], 1, 'BFS visits nodes in the order they are discovered, which is a queue.'),
  q('t12', 'technical', 'databases', 'medium', 'Which SQL command removes all rows but keeps the table?', ['DROP TABLE', 'TRUNCATE TABLE', 'ALTER TABLE', 'REMOVE TABLE'], 1, 'TRUNCATE empties the table; DROP deletes the table itself.'),
  q('t13', 'technical', 'data structures', 'easy', 'Time complexity of inserting at the head of a singly linked list?', ['O(1)', 'O(n)', 'O(log n)', 'O(n²)'], 0, 'Only the head pointer changes.'),
  q('t14', 'technical', 'networking', 'easy', 'Which HTTP status code means "Not Found"?', ['200', '301', '404', '500'], 2, '404 Not Found; 500 is a server error.'),
  q('t15', 'technical', 'oop', 'easy', 'A subclass providing its own version of a parent class method is called:', ['Overloading', 'Overriding', 'Encapsulation', 'Abstraction'], 1, 'Overriding replaces an inherited method; overloading is same name, different parameters.'),
  q('t16', 'technical', 'programming', 'easy', 'What does this Python print? print(7 // 2, 7 % 2)', ['3.5 1', '3 1', '3 0', '4 1'], 1, '// is floor division (3) and % is the remainder (1).'),
  q('t17', 'technical', 'databases', 'medium', 'Which normal form removes partial dependencies on a composite key?', ['1NF', '2NF', '3NF', 'BCNF'], 1, '2NF requires every non-key column to depend on the whole key.'),
  q('t18', 'technical', 'data structures', 'easy', 'How many edges does a tree with n nodes have?', ['n', 'n − 1', 'n + 1', '2n'], 1, 'A tree is connected with no cycles, so it has exactly n − 1 edges.'),
  q('t19', 'technical', 'operating systems', 'medium', 'Which CPU scheduling algorithm can starve long jobs?', ['First come, first served', 'Round robin', 'Shortest job first', 'None of these'], 2, 'Short jobs keep jumping ahead, so a long job may wait forever.'),
  q('t20', 'technical', 'networking', 'easy', 'At which OSI layer does TCP work?', ['Network', 'Transport', 'Session', 'Data link'], 1, 'TCP is a layer-4 (transport) protocol.'),
];
