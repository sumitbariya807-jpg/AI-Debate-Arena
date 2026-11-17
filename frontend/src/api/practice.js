import { apiFetch } from './client';

// ---- practice zone
export const fetchCatalog = () => apiFetch('/api/practice/catalog');
export const startQuiz = (category) => apiFetch('/api/practice/aptitude', { method: 'POST', body: { category } }).then((r) => r.quiz);
export const submitQuiz = (id, answers) => apiFetch(`/api/practice/aptitude/${id}/submit`, { method: 'POST', body: { answers } }).then((r) => r.result);
export const quizHistory = () => apiFetch('/api/practice/aptitude/history').then((r) => r.attempts);

export const startInterview = (role) => apiFetch('/api/practice/interviews', { method: 'POST', body: { role } }).then((r) => r.interview);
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
