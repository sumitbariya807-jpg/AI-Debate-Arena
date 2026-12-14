import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../components/Button.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Input } from '../components/Input.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { SocialSignIn } from '../components/SocialSignIn.jsx';

// Where to go after login: the page that sent us here (e.g. an invite link), else the dashboard.
export function returnPath(state) {
  const from = state?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard';
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get('oauth_error'));

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login({ emailOrUsername, password });
      navigate(returnPath(location.state), { replace: true });
    } catch (err) {
      setError(err?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <GlassCard className="p-6 md:p-8 relative overflow-hidden">
              <div className="absolute -top-10 -left-10 h-40 w-40 rounded-full bg-neon-cyan/15 blur-2xl" />
              <div className="relative">
                <div className="text-xs font-semibold text-neon-cyan/80 uppercase tracking-widest">Welcome back</div>
                <div className="mt-3 text-3xl font-black">Login to your arena</div>
                <div className="mt-3 text-white/70 leading-relaxed">Save debate history, track wins and improve with judge-scored results.</div>
                <div className="mt-5 text-xs text-white/60">Tip: Use your email or username.</div>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        <div className="lg:col-span-7">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.05 }}>
            <GlassCard className="p-6 md:p-8">
              <div className="mb-5"><SocialSignIn next={returnPath(location.state)} /></div>
              <form onSubmit={onSubmit} className="space-y-5">
                <label className="block">
                  <span className="text-sm font-semibold">Email or Username</span>
                  <Input autoComplete="username" value={emailOrUsername} onChange={(e) => setEmailOrUsername(e.target.value)} placeholder="e.g. alex@domain.com" />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Password</span>
                  <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                </label>

                <div className="-mt-2 text-right text-sm"><Link to="/forgot-password" className="text-white/60 hover:text-white underline-offset-4 hover:underline">Forgot password?</Link></div>

                {error ? <div className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div> : null}

                <Button type="submit" disabled={loading} className="w-full" aria-disabled={loading}>
                  {loading ? 'Signing in…' : 'Login'}
                </Button>

                <div className="text-sm text-white/60">
                  New here?{' '}
                  <Link to="/register" state={location.state} className="text-neon-cyan/90 hover:underline">Create an account</Link>
                </div>
              </form>
            </GlassCard>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

