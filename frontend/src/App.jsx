import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdmin, RequireAuth } from './auth/guards.jsx';

import { Shell } from './components/Shell.jsx';

import { Landing } from './pages/Landing.jsx';
import { Login } from './pages/Login.jsx';
import { Register } from './pages/Register.jsx';
import { TopicSelect } from './pages/TopicSelect.jsx';
import { DebateArena } from './pages/DebateArena.jsx';
import { JudgeResults } from './pages/JudgeResults.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { Leaderboard } from './pages/Leaderboard.jsx';
import { Profile } from './pages/Profile.jsx';
import { AdminPanel } from './pages/AdminPanel.jsx';
import { JoinRoom } from './pages/JoinRoom.jsx';
import { RoomPage } from './pages/RoomPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="topics" element={<TopicSelect />} />
        <Route path="leaderboard" element={<Leaderboard />} />

        <Route element={<RequireAuth />}> 
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="profile" element={<Profile />} />
          <Route path="debate/:id" element={<DebateArena />} />
          <Route path="judge/:id" element={<JudgeResults />} />
          <Route path="join" element={<JoinRoom />} />
          <Route path="room/:code" element={<RoomPage />} />
        </Route>

        <Route element={<RequireAdmin />}> 
          <Route path="admin" element={<AdminPanel />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}


