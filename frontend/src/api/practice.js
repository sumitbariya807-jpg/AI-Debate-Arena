import { apiFetch } from './client';

// ---- practice zone
export const fetchCatalog = () => apiFetch('/api/practice/interviews/catalog');

// aptitude practice: mode = topic | random | timed | daily
export const fetchAptitudeCatalog = () => apiFetch('/api/practice/aptitude/catalog');
export const startQuiz = (opts) => apiFetch('/api/practice/aptitude', { method: 'POST', body: opts }).then((r) => r.quiz);
export const submitQuiz = (id, answers) => apiFetch(`/api/practice/aptitude/${id}/submit`, { method: 'POST', body: { answers } }).then((r) => r.result);
export const quizHistory = () => apiFetch('/api/practice/aptitude/history').then((r) => r.attempts);
export const fetchAnalytics = () => apiFetch('/api/practice/analytics');

// mock exams
export const fetchExams = () => apiFetch('/api/practice/exams').then((r) => r.exams);
export const examHistory = () => apiFetch('/api/practice/exams/history').then((r) => r.attempts);
export const startExam = (configId) => apiFetch(`/api/practice/exams/${configId}/start`, { method: 'POST', body: {} }).then((r) => r.attempt);
export const fetchExamAttempt = (id) => apiFetch(`/api/practice/exam-attempts/${id}`).then((r) => r.attempt);
export const saveExamAnswer = (id, body) => apiFetch(`/api/practice/exam-attempts/${id}/answer`, { method: 'PATCH', body }).then((r) => r.saved);
export const recordExamEvent = (id, type) => apiFetch(`/api/practice/exam-attempts/${id}/event`, { method: 'POST', body: { type } });
export const submitExam = (id) => apiFetch(`/api/practice/exam-attempts/${id}/submit`, { method: 'POST', body: {} }).then((r) => r.attempt);

// interviews
export const startInterview = (role, category, resumeText) =>
  apiFetch('/api/practice/interviews', { method: 'POST', body: { role, category, resumeText } }).then((r) => r.interview);
export const fetchInterview = (id) => apiFetch(`/api/practice/interviews/${id}`).then((r) => r.interview);
export const answerInterview = (id, answer) => apiFetch(`/api/practice/interviews/${id}/answer`, { method: 'POST', body: { answer } }).then((r) => r.interview);
export const interviewHistory = () => apiFetch('/api/practice/interviews/history').then((r) => r.interviews);

export const startExhibition = (topicId, maxRounds) =>
  apiFetch('/api/practice/exhibitions', { method: 'POST', body: { topicId, maxRounds } }).then((r) => r.exhibition);
export const fetchExhibition = (id) => apiFetch(`/api/practice/exhibitions/${id}`).then((r) => r.exhibition);
export const recentExhibitions = () => apiFetch('/api/practice/exhibitions/recent').then((r) => r.exhibitions);

export const factCheck = (text) => apiFetch('/api/practice/fact-check', { method: 'POST', body: { text } });

// ---- me
export const fetchProgress = () => apiFetch('/api/me/progress').then((r) => r.progress);
export const fetchDna = () => apiFetch('/api/me/dna').then((r) => r.dna);
export const fetchCareer = () => apiFetch('/api/me/career').then((r) => r.career);
export const fetchMyRooms = () => apiFetch('/api/me/rooms').then((r) => r.rooms);
export const updateProfile = (changes) => apiFetch('/api/me/profile', { method: 'PATCH', body: changes }).then((r) => r.user);

// ---- live / invites / boards
export const fetchLive = () => apiFetch('/api/rooms/live');
export const fetchInvites = () => apiFetch('/api/rooms/invites').then((r) => r.invites);
export const declineInvite = (id) => apiFetch(`/api/rooms/invites/${id}/decline`, { method: 'POST', body: {} });
export const inviteToRoom = (code, username) => apiFetch(`/api/rooms/${code}/invite`, { method: 'POST', body: { username } });
export const fetchXpBoard = (period) => apiFetch(`/api/leaderboard/xp?period=${period}`);
export const fetchEloBoard = () => apiFetch('/api/leaderboard/elo');

// ---- admin: assessments
const A = '/api/admin/assessments';
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null)).toString();
export const adminList = (kind, params = {}) => apiFetch(`${A}/${kind}${Object.keys(params).length ? `?${qs(params)}` : ''}`);
export const adminCreate = (kind, body) => apiFetch(`${A}/${kind}`, { method: 'POST', body });
export const adminUpdate = (kind, id, body) => apiFetch(`${A}/${kind}/${id}`, { method: 'PATCH', body });
export const adminDelete = (kind, id) => apiFetch(`${A}/${kind}/${id}`, { method: 'DELETE' });

// coding round
export const fetchProblems = () => apiFetch('/api/practice/coding');
export const fetchProblem = (slug) => apiFetch(`/api/practice/coding/${slug}`).then((r) => r.problem);
export const runCode = (slug, body) => apiFetch(`/api/practice/coding/${slug}/run`, { method: 'POST', body }).then((r) => r.run);
export const submitCode = (slug, body) => apiFetch(`/api/practice/coding/${slug}/submit`, { method: 'POST', body }).then((r) => r.submission);

// study plan
export const fetchPlan = () => apiFetch('/api/practice/plan').then((r) => r.plan);
export const createPlan = (body) => apiFetch('/api/practice/plan', { method: 'POST', body }).then((r) => r.plan);
export const setPlanTask = (day, task, done) => apiFetch(`/api/practice/plan/days/${day}/tasks/${task}`, { method: 'PATCH', body: { done } }).then((r) => r.plan);
export const deletePlan = () => apiFetch('/api/practice/plan', { method: 'DELETE' });
