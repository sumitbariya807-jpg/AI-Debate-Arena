import React from 'react';
import { Outlet, useLocation, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../auth/AuthContext.jsx';

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-9 w-9 rounded-2xl glass overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-neon.cyan/60 via-neon.purple/60 to-neon.pink/60 blur-lg" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(34,211,238,.65),transparent_55%),radial-gradient(circle_at_70%_70%,rgba(244,114,182,.55),transparent_60%)]" />
        <div className="absolute inset-0 border border-white/10" />
        <div className="relative flex h-full items-center justify-center font-black text-white/90">
          ADA
        </div>
      </div>
      <div className="leading-tight">
        <div className="text-sm font-semibold text-white">AI Debate</div>
        <div className="text-xs text-white/60">Arena</div>
      </div>
    </div>
  );
}

export function Shell() {
  const { isAuthenticated, user, logout } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#070A12] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/3 h-96 w-96 rounded-full bg-neon.cyan/20 blur-3xl" />
        <div className="absolute -top-20 right-1/3 h-96 w-96 rounded-full bg-neon.pink/20 blur-3xl" />
        <div className="absolute bottom-0 left-10 h-80 w-80 rounded-full bg-neon.purple/20 blur-3xl" />
      </div>

      <header className="sticky top-0 relative z-20 border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <button onClick={() => navigate('/')} className="focus-ring rounded-xl">
              <Logo />
            </button>

            <nav className="hidden md:flex items-center gap-1.5">
              <NavLink
                to="/"
                className={({ isActive }) =>
                      `px-3 py-2 rounded-xl text-sm transition ${
                        isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                Home
              </NavLink>
              <NavLink
                to="/topics"
                className={({ isActive }) =>
                      `px-3 py-2 rounded-xl text-sm transition ${
                        isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                Topics
              </NavLink>
              <NavLink
                to="/leaderboard"
                className={({ isActive }) =>
                      `px-3 py-2 rounded-xl text-sm transition ${
                        isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                Leaderboard
              </NavLink>
            </nav>

            <div className="flex items-center gap-2">
              {isAuthenticated ? (
                <div className="hidden sm:flex items-center gap-2">
                  <NavLink
                    to="/dashboard"
                    className={({ isActive }) =>
                      `px-3 py-2 rounded-xl text-sm transition ${
                        isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'
                      }`
                    }
                  >
                    Dashboard
                  </NavLink>
                  <button
                    onClick={() => navigate('/profile')}
                    className="px-3 py-2 rounded-xl text-sm text-white/85 hover:bg-white/5 transition border border-transparent hover:border-white/10"
                  >
                    {user?.username}
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      navigate('/');
                    }}
                    className="px-3 py-2 rounded-xl text-sm bg-white/10 hover:bg-white/15 text-white/90 transition"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <button
                    onClick={() => navigate('/login')}
                    className="px-3 py-2 rounded-xl text-sm bg-white/5 hover:bg-white/10 border border-white/10 transition"
                  >
                    Login
                  </button>
                  <button
                    onClick={() => navigate('/register')}
                    className="px-3 py-2 rounded-xl text-sm bg-gradient-to-r from-neon.cyan/30 via-neon.purple/30 to-neon.pink/30 hover:from-neon.cyan/45 hover:via-neon.purple/45 hover:to-neon.pink/45 border border-white/10 transition"
                  >
                    Register
                  </button>
                </div>
              )}

              <div className="sm:hidden">
                <button
                  className="px-3 py-2 rounded-xl text-sm bg-white/5 border border-white/10"
                  onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login')}
                >
                  {isAuthenticated ? 'Dashboard' : 'Login'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="relative z-10 border-t border-white/10 mt-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 text-sm text-white/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>© {new Date().getFullYear()} AI Debate Arena</div>
          <div className="flex items-center gap-3">
            <span className="px-2 py-1 rounded-lg glass">Glass UI</span>
            <span className="px-2 py-1 rounded-lg glass">WebSocket AI</span>
            <span className="px-2 py-1 rounded-lg glass">AI Judge</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

