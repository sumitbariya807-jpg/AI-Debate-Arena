// Mock interview question bank, used directly or as the fallback when
// Gemini isn't available to generate role-specific questions.
export const INTERVIEW_ROLES = {
  software: 'Software Engineer',
  data: 'Data Analyst',
  product: 'Product Manager',
  marketing: 'Marketing Associate',
  general: 'General / HR round',
};

const COMMON = [
  'Tell me about yourself and why you are interested in this role.',
  'Describe a time you disagreed with a teammate. How did you handle it?',
  'Tell me about a project you are proud of. What was your specific contribution?',
  'Describe a time you failed or made a mistake. What did you learn?',
  'Where do you see yourself in three years, and how does this role fit?',
];

export const INTERVIEW_QUESTIONS = {
  software: [
    'Walk me through how you would debug a web page that loads slowly for some users but not others.',
    'Explain the difference between a process and a thread, with an example of when you would use each.',
    'How would you design a URL shortener? Mention storage, collisions and scaling.',
    'Tell me about a bug that took you a long time to find. How did you finally track it down?',
    'How do you make sure your code is maintainable when working in a team?',
  ],
  data: [
    'How would you explain a p-value to a non-technical manager?',
    'A key metric dropped 15% overnight. Walk me through how you would investigate.',
    'When would you choose a median over a mean? Give an example.',
    'Describe how you would clean a messy dataset with missing values and duplicates.',
    'Tell me about an analysis you did that changed a decision.',
  ],
  product: [
    'How would you decide what to build next when you have more requests than capacity?',
    'Pick a product you use daily. What one change would you make, and how would you measure success?',
    'Engineering says a feature will take twice as long as planned. What do you do?',
    'How do you write a good user story? Give an example.',
    'Describe a time you used data to change a stakeholder’s mind.',
  ],
  marketing: [
    'How would you launch a new app with a small budget?',
    'Which metrics would you track for a social media campaign, and why?',
    'Tell me about a campaign or ad you admire. What makes it work?',
    'How would you position our product against a bigger competitor?',
    'Describe a time you had to persuade someone with limited evidence.',
  ],
  general: COMMON,
};

export const INTERVIEW_LENGTH = 5;
