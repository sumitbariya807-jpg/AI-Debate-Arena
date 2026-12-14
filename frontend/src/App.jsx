import React, { lazy } from 'react';
import { useAuth } from './auth/AuthContext.jsx';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdmin, RequireAuth } from './auth/guards.jsx';

import { Shell } from './components/Shell.jsx';
// The landing and auth pages are in the main bundle so the first visit is fast;
// every other page is its own chunk, loaded when it's opened.
import { Landing } from './pages/Landing.jsx';
import { Login } from './pages/Login.jsx';
import { Register } from './pages/Register.jsx';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/AccountPages.jsx';
import { Privacy, Terms } from './pages/Legal.jsx';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));

const TopicSelect = page(() => import('./pages/TopicSelect.jsx'), 'TopicSelect');
const DebateArena = page(() => import('./pages/DebateArena.jsx'), 'DebateArena');
const JudgeResults = page(() => import('./pages/JudgeResults.jsx'), 'JudgeResults');
const Dashboard = page(() => import('./pages/Dashboard.jsx'), 'Dashboard');
const Leaderboard = page(() => import('./pages/Leaderboard.jsx'), 'Leaderboard');
const Profile = page(() => import('./pages/Profile.jsx'), 'Profile');
const AdminPanel = page(() => import('./pages/AdminPanel.jsx'), 'AdminPanel');
const JoinRoom = page(() => import('./pages/JoinRoom.jsx'), 'JoinRoom');
const RoomPage = page(() => import('./pages/RoomPage.jsx'), 'RoomPage');
const Practice = page(() => import('./pages/Practice.jsx'), 'Practice');
const Aptitude = page(() => import('./pages/Aptitude.jsx'), 'Aptitude');
const Interview = page(() => import('./pages/Interview.jsx'), 'Interview');
const ExhibitionStart = page(() => import('./pages/Exhibition.jsx'), 'ExhibitionStart');
const ExhibitionView = page(() => import('./pages/Exhibition.jsx'), 'ExhibitionView');
const FactCheck = page(() => import('./pages/FactCheck.jsx'), 'FactCheck');
const Live = page(() => import('./pages/Live.jsx'), 'Live');
const ExamList = page(() => import('./pages/Exams.jsx'), 'ExamList');
const ExamAttempt = page(() => import('./pages/Exams.jsx'), 'ExamAttempt');
const CodingList = page(() => import('./pages/Coding.jsx'), 'CodingList');
const CodingProblem = page(() => import('./pages/Coding.jsx'), 'CodingProblem');
const StudyPlan = page(() => import('./pages/StudyPlan.jsx'), 'StudyPlan');
const AdminAssessments = page(() => import('./pages/AdminAssessments.jsx'), 'AdminAssessments');

// Admins land on the admin dashboard; everyone else on their own progress.
function DashboardOrAdmin() {
  const { role, loading } = useAuth();
  if (loading) return null;
  return role === 'admin' ? <Navigate to="/admin" replace /> : <Dashboard />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="topics" element={<TopicSelect />} />
        <Route path="leaderboard" element={<Leaderboard />} />

        <Route element={<RequireAuth />}>
          <Route path="dashboard" element={<DashboardOrAdmin />} />
          <Route path="profile" element={<Profile />} />
          <Route path="debate/:id" element={<DebateArena />} />
          <Route path="judge/:id" element={<JudgeResults />} />
          <Route path="join" element={<JoinRoom />} />
          <Route path="room/:code" element={<RoomPage />} />
          <Route path="practice" element={<Practice />} />
          <Route path="practice/aptitude" element={<Aptitude />} />
          <Route path="practice/interview" element={<Interview />} />
          <Route path="practice/exams" element={<ExamList />} />
          <Route path="practice/exams/attempt/:id" element={<ExamAttempt />} />
          <Route path="practice/coding" element={<CodingList />} />
          <Route path="practice/coding/:slug" element={<CodingProblem />} />
          <Route path="practice/plan" element={<StudyPlan />} />
          <Route path="practice/exhibition" element={<ExhibitionStart />} />
          <Route path="practice/exhibition/:id" element={<ExhibitionView />} />
          <Route path="practice/fact-check" element={<FactCheck />} />
          <Route path="live" element={<Live />} />
        </Route>

        <Route element={<RequireAdmin />}>
          <Route path="admin" element={<AdminPanel />} />
          <Route path="admin/assessments" element={<AdminAssessments />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
