// Aptitude question bank. `answer` is the index into `options`.
// Kept in code (not the DB) so it is versioned and reviewable; ids are stable.
export const APTITUDE_CATEGORIES = {
  quantitative: 'Quantitative',
  logical: 'Logical reasoning',
  verbal: 'Verbal reasoning',
};

export const APTITUDE_QUESTIONS = [
  // ---------------- quantitative
  { id: 'q01', category: 'quantitative', q: 'A shirt costs ₹800 after a 20% discount. What was the original price?', options: ['₹960', '₹1,000', '₹1,040', '₹1,200'], answer: 1, explain: '0.8 × P = 800, so P = 1,000.' },
  { id: 'q02', category: 'quantitative', q: 'A train covers 180 km in 2.5 hours. What is its average speed?', options: ['64 km/h', '70 km/h', '72 km/h', '75 km/h'], answer: 2, explain: '180 ÷ 2.5 = 72 km/h.' },
  { id: 'q03', category: 'quantitative', q: 'If 6 workers finish a job in 10 days, how many days do 4 workers need?', options: ['12', '14', '15', '16'], answer: 2, explain: 'Work = 60 worker-days; 60 ÷ 4 = 15.' },
  { id: 'q04', category: 'quantitative', q: 'What is 15% of 240 plus 25% of 120?', options: ['60', '66', '72', '78'], answer: 1, explain: '36 + 30 = 66.' },
  { id: 'q05', category: 'quantitative', q: 'Simple interest on ₹5,000 at 8% per year for 3 years is:', options: ['₹1,000', '₹1,200', '₹1,250', '₹1,500'], answer: 1, explain: '5,000 × 0.08 × 3 = 1,200.' },
  { id: 'q06', category: 'quantitative', q: 'The ratio of boys to girls is 3:5 in a class of 40. How many girls?', options: ['15', '20', '24', '25'], answer: 3, explain: '5/8 × 40 = 25.' },
  { id: 'q07', category: 'quantitative', q: 'The average of 5 numbers is 18. Four of them sum to 70. The fifth is:', options: ['18', '20', '22', '24'], answer: 1, explain: 'Total 90 − 70 = 20.' },
  { id: 'q08', category: 'quantitative', q: 'A price rises 10% and then falls 10%. The net change is:', options: ['0%', '−1%', '+1%', '−2%'], answer: 1, explain: '1.1 × 0.9 = 0.99, a 1% fall.' },
  { id: 'q09', category: 'quantitative', q: 'What is the next number: 3, 7, 15, 31, …?', options: ['47', '55', '62', '63'], answer: 3, explain: 'Each term is ×2 + 1: 31 × 2 + 1 = 63.' },
  { id: 'q10', category: 'quantitative', q: 'Two pipes fill a tank in 6 h and 3 h. Together they take:', options: ['1.5 h', '2 h', '2.5 h', '4.5 h'], answer: 1, explain: '1/6 + 1/3 = 1/2 tank per hour → 2 h.' },
  { id: 'q11', category: 'quantitative', q: 'A product bought for ₹400 is sold for ₹500. Profit percentage?', options: ['20%', '22.5%', '25%', '30%'], answer: 2, explain: '100 ÷ 400 = 25%.' },
  { id: 'q12', category: 'quantitative', q: 'How many seconds are in 2.5 hours?', options: ['7,500', '8,400', '9,000', '9,600'], answer: 2, explain: '2.5 × 3,600 = 9,000.' },

  // ---------------- logical
  { id: 'l01', category: 'logical', q: 'All analysts are graduates. Some graduates are designers. Which must be true?', options: ['Some analysts are designers', 'All designers are graduates', 'No analyst is a designer', 'None of these must be true'], answer: 3, explain: 'Nothing links analysts to designers, and designers to graduates is only "some".' },
  { id: 'l02', category: 'logical', q: 'If CAT is coded as DBU, how is DOG coded?', options: ['EPH', 'EPI', 'DPH', 'FQI'], answer: 0, explain: 'Each letter shifts +1: D→E, O→P, G→H.' },
  { id: 'l03', category: 'logical', q: 'Find the odd one out: 2, 3, 5, 9, 11', options: ['3', '5', '9', '11'], answer: 2, explain: '9 is the only non-prime.' },
  { id: 'l04', category: 'logical', q: 'A is taller than B. C is shorter than B. D is taller than A. Who is shortest?', options: ['A', 'B', 'C', 'D'], answer: 2, explain: 'Order: D > A > B > C.' },
  { id: 'l05', category: 'logical', q: 'Today is Wednesday. What day is it 45 days from now?', options: ['Thursday', 'Friday', 'Saturday', 'Sunday'], answer: 2, explain: '45 mod 7 = 3; Wednesday + 3 = Saturday.' },
  { id: 'l06', category: 'logical', q: 'Pointing to a man, Ria says "His mother is my mother’s only daughter." How is the man related to Ria?', options: ['Brother', 'Son', 'Nephew', 'Cousin'], answer: 1, explain: 'Her mother’s only daughter is Ria herself, so he is her son.' },
  { id: 'l07', category: 'logical', q: 'Next in the series: AZ, BY, CX, …', options: ['DV', 'DW', 'EW', 'DX'], answer: 1, explain: 'First letter +1, second letter −1.' },
  { id: 'l08', category: 'logical', q: 'If no fish can fly and some birds can fly, which follows?', options: ['No bird is a fish', 'Some birds are not fish', 'All fish are birds', 'Some fish are birds'], answer: 1, explain: 'Birds that fly cannot be fish, so at least some birds are not fish.' },
  { id: 'l09', category: 'logical', q: 'A clock shows 3:15. What is the angle between the hands?', options: ['0°', '7.5°', '15°', '22.5°'], answer: 1, explain: 'Hour hand moves 7.5° past 3 in 15 minutes; minute hand is on 3.' },
  { id: 'l10', category: 'logical', q: 'Statement: "Sales rose after the ad campaign." Which is an assumption?', options: ['The campaign caused the rise', 'Sales will keep rising', 'Ads are expensive', 'Competitors cut prices'], answer: 0, explain: 'Concluding success from the timing assumes causation.' },
  { id: 'l11', category: 'logical', q: 'Five people sit in a row. P is left of Q, R is right of Q, S is between P and Q. Who is in the middle if T is at the far right?', options: ['P', 'S', 'Q', 'R'], answer: 2, explain: 'Order: P, S, Q, R, T.' },
  { id: 'l12', category: 'logical', q: 'Which number replaces ?: 4 → 16, 6 → 36, 9 → ?', options: ['72', '81', '90', '99'], answer: 1, explain: 'Each number is squared.' },

  // ---------------- verbal
  { id: 'v01', category: 'verbal', q: 'Choose the synonym of "concise".', options: ['Lengthy', 'Brief', 'Vague', 'Complex'], answer: 1, explain: 'Concise means brief and to the point.' },
  { id: 'v02', category: 'verbal', q: 'Choose the antonym of "candid".', options: ['Frank', 'Open', 'Evasive', 'Honest'], answer: 2, explain: 'Candid means open; evasive is the opposite.' },
  { id: 'v03', category: 'verbal', q: 'Pick the correctly spelled word.', options: ['Accomodate', 'Acommodate', 'Accommodate', 'Acomodate'], answer: 2, explain: 'Double c, double m.' },
  { id: 'v04', category: 'verbal', q: 'Fill the blank: "Neither the manager nor the employees ___ aware of the change."', options: ['was', 'were', 'is', 'has been'], answer: 1, explain: 'The verb agrees with the nearer subject, "employees".' },
  { id: 'v05', category: 'verbal', q: 'Which sentence is grammatically correct?', options: ['Each of the students have a laptop.', 'Each of the students has a laptop.', 'Each of the student has laptops.', 'Each students has a laptop.'], answer: 1, explain: '"Each" is singular.' },
  { id: 'v06', category: 'verbal', q: 'Book is to Author as Building is to:', options: ['Tenant', 'Architect', 'Brick', 'City'], answer: 1, explain: 'The creator relationship.' },
  { id: 'v07', category: 'verbal', q: 'Choose the word that best fits: "Her argument was ___; every claim was backed by data."', options: ['tenuous', 'compelling', 'ambiguous', 'superficial'], answer: 1, explain: 'Backed by data → compelling.' },
  { id: 'v08', category: 'verbal', q: 'What does "to play devil’s advocate" mean?', options: ['To act wickedly', 'To argue a view you may not hold, to test it', 'To defend a criminal', 'To change sides often'], answer: 1, explain: 'It means arguing the opposite side to test an idea.' },
  { id: 'v09', category: 'verbal', q: 'Identify the logical fallacy: "Everyone is buying it, so it must be good."', options: ['Straw man', 'Bandwagon', 'Ad hominem', 'False dilemma'], answer: 1, explain: 'Appeal to popularity is the bandwagon fallacy.' },
  { id: 'v10', category: 'verbal', q: 'Identify the fallacy: "You can’t trust his climate data; he failed school."', options: ['Ad hominem', 'Slippery slope', 'Circular reasoning', 'Red herring'], answer: 0, explain: 'It attacks the person, not the argument.' },
  { id: 'v11', category: 'verbal', q: 'Choose the most formal phrasing for an email.', options: ['Gonna send it soon.', 'I will send it shortly.', 'Send it later k?', 'Will do asap!!'], answer: 1, explain: 'Complete, polite and precise.' },
  { id: 'v12', category: 'verbal', q: 'Which word means "able to be seen through"?', options: ['Opaque', 'Translucent', 'Transparent', 'Reflective'], answer: 2, explain: 'Transparent: fully see-through.' },
];

export const QUIZ_LENGTH = 10;
export const QUIZ_TIME_LIMIT_SEC = 10 * 60;
