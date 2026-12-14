import React, { Suspense, useEffect, useState } from 'react';
import { ErrorBoundary, PageFallback } from './ErrorBoundary.jsx';
import { AccountNotices } from './AccountNotices.jsx';
import { useOutlet, useLocation, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../auth/AuthContext.jsx';
import { fetchInvites } from '../api/practice';

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-ember-400 text-ink shadow-[0_8px_24px_-8px_rgba(232,160,106,0.8)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 19 12 5l7 14" />
          <path d="M8.5 13h7" />
        </svg>
      </div>
      <div className="leading-none text-left">
        <div className="font-display text-[13px] font-semibold tracking-tight text-white">Debate Arena</div>
        <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">AI · Live · Practice</div>
      </div>
    </div>
  );
}

const navClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition ${
    isActive ? 'text-ink bg-stone-100' : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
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
  // Snapshot of the current page. The page that's animating out keeps its
  // own snapshot; a live <Outlet/> would render the NEW page inside the old
  // wrapper and then mount it a second time, wiping anything typed.
  const outlet = useOutlet();
  const loc = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteCount, setInviteCount] = useState(0);

  // Light polling for pending room invitations (shown as a dot on Dashboard)
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let timer;
    const check = () =>
      fetchInvites()
        .then((xs) => setInviteCount(xs.length))
        .catch(() => {})
        .finally(() => (timer = setTimeout(check, 30_000)));
    check();
    return () => clearTimeout(timer);
  }, [isAuthenticated, loc.pathname]);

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

  // Go to the public home page first, then end the session: clearing the
  // user on a protected page would make its guard redirect to /login.
  async function doLogout() {
    setMenuOpen(false);
    await logout('/');
    navigate('/');
  }

  // Placement prep first; debating is the communication-practice part
  // Admins manage the platform: their menu is the admin area, not student practice
  const mainLinks = role === 'admin' ? [
    { to: '/admin', label: 'Admin dashboard', end: true },
    { to: '/admin/assessments', label: 'Assessments' },
    { to: '/live', label: 'Live debates' },
    { to: '/leaderboard', label: 'Leaderboard' },
  ] : [
    { to: '/practice', label: 'Prepare', end: true },
    { to: '/practice/exams', label: 'Mock exams' },
    { to: '/practice/coding', label: 'Coding' },
    { to: '/practice/interview', label: 'Interviews' },
    { to: '/topics', label: 'Debate' },
    { to: '/live', label: 'Live' },
    { to: '/leaderboard', label: 'Leaderboard' },
  ];

  return (
    <div className="min-h-screen text-white">
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-ink/70 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <button onClick={() => navigate('/')} className="focus-ring rounded-xl" aria-label="AI Debate Arena home">
              <Logo />
            </button>

            <nav className="hidden xl:flex items-center gap-0.5" aria-label="Main">
              {mainLinks.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
                  {l.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              {isAuthenticated ? (
                <div className="hidden xl:flex items-center gap-2">
                  {role === 'admin' ? null : <NavLink to="/dashboard" className={navClass}>
                    <span className="relative">
                      Dashboard
                      {inviteCount ? <span className="absolute -right-2.5 -top-1 h-2 w-2 rounded-full bg-ember-500" aria-label={`${inviteCount} invitations`} /> : null}
                    </span>
                  </NavLink>}
                  <button
                    onClick={() => navigate('/profile')}
                    className="max-w-[9rem] truncate px-3 py-2 rounded-xl text-sm text-white/85 hover:bg-white/5 transition border border-transparent hover:border-white/10"
                    title={user?.username}
                    aria-label={`Profile: ${user?.username || ''}`}
                  >
                    {user?.username}
                  </button>
                  <button onClick={doLogout} className="px-3 py-2 rounded-xl text-sm bg-white/10 hover:bg-white/15 text-white/90 transition">
                    Logout
                  </button>
                </div>
              ) : (
                <div className="hidden xl:flex items-center gap-2">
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
                className="xl:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl bg-white/5 border border-white/10 text-white/90 focus-ring"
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
              className="xl:hidden overflow-hidden border-t border-white/10 bg-[#070A12]/95"
            >
              <div className="px-4 py-3 space-y-1">
                {mainLinks.map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.end} className={mobileNavClass}>
                    {l.label}
                  </NavLink>
                ))}
                {isAuthenticated ? (
                  <>
                    {role === 'admin' ? null : (
                      <NavLink to="/dashboard" className={mobileNavClass}>
                        Dashboard
                      </NavLink>
                    )}
                    <NavLink to="/profile" className={mobileNavClass}>
                      Profile{user?.username ? ` (${user.username})` : ''}
                    </NavLink>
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
      <AccountNotices />

      <main className="relative z-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <ErrorBoundary key={loc.pathname}>
              <Suspense fallback={<PageFallback />}>
                {outlet}
              </Suspense>
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="relative z-10 border-t border-white/10 mt-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 text-sm text-white/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>© {new Date().getFullYear()} AI Debate Arena</div>
          <div className="flex flex-wrap items-center gap-3">
            <NavLink to="/privacy" className="hover:text-white">Privacy</NavLink>
            <NavLink to="/terms" className="hover:text-white">Terms</NavLink>
            <span className="label-mono">Practise · Prepare · Get placed</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
