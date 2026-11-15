import React, { useEffect, useState } from 'react';
import { Outlet, useLocation, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../auth/AuthContext.jsx';

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-9 w-9 rounded-2xl glass overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-neon-cyan/60 via-neon-purple/60 to-neon-pink/60 blur-lg" />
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

const navClass = ({ isActive }) =>
  `px-3 py-2 rounded-xl text-sm transition ${
    isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'
  }`;

const mobileNavClass = ({ isActive }) =>
  `block px-4 py-3 rounded-xl text-base transition ${
    isActive ? 'text-white bg-white/10 border border-white/10' : 'text-white/80 hover:text-white hover:bg-white/5'
  }`;

function MenuIcon({ open }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      {open ? (
        <>
          <path d="M6 6l12 12" />
          <path d="M18 6L6 18" />
        </>
      ) : (
        <>
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </>
      )}
    </svg>
  );
}

export function Shell() {
  const { isAuthenticated, user, role, logout } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu whenever the route changes
  useEffect(() => {
    setMenuOpen(false);
  }, [loc.pathname]);

  // Close on Escape
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  function doLogout() {
    logout();
    setMenuOpen(false);
    navigate('/');
  }

  const mainLinks = [
    { to: '/', label: 'Home', end: true },
    { to: '/topics', label: 'Topics' },
    { to: '/leaderboard', label: 'Leaderboard' },
  ];

  return (
    <div className="min-h-screen bg-[#070A12] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/3 h-96 w-96 rounded-full bg-neon-cyan/20 blur-3xl" />
        <div className="absolute -top-20 right-1/3 h-96 w-96 rounded-full bg-neon-pink/20 blur-3xl" />
        <div className="absolute bottom-0 left-10 h-80 w-80 rounded-full bg-neon-purple/20 blur-3xl" />
      </div>

      <header className="sticky top-0 z-20 border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <button onClick={() => navigate('/')} className="focus-ring rounded-xl" aria-label="AI Debate Arena home">
              <Logo />
            </button>

            <nav className="hidden md:flex items-center gap-1.5" aria-label="Main">
              {mainLinks.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
                  {l.label}
                </NavLink>
              ))}
              {role === 'admin' ? (
                <NavLink to="/admin" className={navClass}>
                  Admin
                </NavLink>
              ) : null}
            </nav>

            <div className="flex items-center gap-2">
              {isAuthenticated ? (
                <div className="hidden md:flex items-center gap-2">
                  <NavLink to="/dashboard" className={navClass}>
                    Dashboard
                  </NavLink>
                  <button
                    onClick={() => navigate('/profile')}
                    className="px-3 py-2 rounded-xl text-sm text-white/85 hover:bg-white/5 transition border border-transparent hover:border-white/10"
                  >
                    {user?.username}
                  </button>
                  <button onClick={doLogout} className="px-3 py-2 rounded-xl text-sm bg-white/10 hover:bg-white/15 text-white/90 transition">
                    Logout
                  </button>
                </div>
              ) : (
                <div className="hidden md:flex items-center gap-2">
                  <button
                    onClick={() => navigate('/login')}
                    className="px-3 py-2 rounded-xl text-sm bg-white/5 hover:bg-white/10 border border-white/10 transition"
                  >
                    Login
                  </button>
                  <button
                    onClick={() => navigate('/register')}
                    className="px-3 py-2 rounded-xl text-sm bg-gradient-to-r from-neon-cyan/30 via-neon-purple/30 to-neon-pink/30 hover:from-neon-cyan/45 hover:via-neon-purple/45 hover:to-neon-pink/45 border border-white/10 transition"
                  >
                    Register
                  </button>
                </div>
              )}

              <button
                type="button"
                className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl bg-white/5 border border-white/10 text-white/90 focus-ring"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <MenuIcon open={menuOpen} />
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen ? (
            <motion.nav
              id="mobile-menu"
              aria-label="Mobile"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden overflow-hidden border-t border-white/10 bg-[#070A12]/95"
            >
              <div className="px-4 py-3 space-y-1">
                {mainLinks.map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.end} className={mobileNavClass}>
                    {l.label}
                  </NavLink>
                ))}
                {isAuthenticated ? (
                  <>
                    <NavLink to="/dashboard" className={mobileNavClass}>
                      Dashboard
                    </NavLink>
                    <NavLink to="/profile" className={mobileNavClass}>
                      Profile{user?.username ? ` (${user.username})` : ''}
                    </NavLink>
                    {role === 'admin' ? (
                      <NavLink to="/admin" className={mobileNavClass}>
                        Admin
                      </NavLink>
                    ) : null}
                    <div className="pt-2 mt-2 border-t border-white/10">
                      <button onClick={doLogout} className="w-full text-left px-4 py-3 rounded-xl text-base bg-white/10 hover:bg-white/15">
                        Logout
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="pt-2 mt-2 border-t border-white/10 grid grid-cols-2 gap-2">
                    <NavLink to="/login" className={mobileNavClass}>
                      Login
                    </NavLink>
                    <NavLink to="/register" className={mobileNavClass}>
                      Register
                    </NavLink>
                  </div>
                )}
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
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
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-2 py-1 rounded-lg glass">Glass UI</span>
            <span className="px-2 py-1 rounded-lg glass">WebSocket AI</span>
            <span className="px-2 py-1 rounded-lg glass">AI Judge</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
