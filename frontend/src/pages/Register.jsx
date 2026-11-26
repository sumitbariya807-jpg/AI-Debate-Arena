import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../components/Button.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Input } from '../components/Input.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { returnPath } from './Login.jsx';

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await register({ fullName, username, email, password });
      navigate(returnPath(location.state), { replace: true });
    } catch (err) {
      setError(err?.message || 'Registration failed');
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <GlassCard className="p-6 md:p-8 relative overflow-hidden">
              <div className="absolute -top-10 -left-10 h-40 w-40 rounded-full bg-neon-purple/15 blur-2xl" />
              <div className="relative">
                <div className="text-xs font-semibold text-neon-purple/80 uppercase tracking-widest">Create account</div>
                <div className="mt-3 text-3xl font-black">Start debating</div>
                <div className="mt-3 text-white/70 leading-relaxed">Build an argument archive, see your judge scores, and climb the leaderboard.</div>
                <div className="mt-5 text-xs text-white/60">No credit card. No noise. Just debate.</div>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        <div className="lg:col-span-7">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.05 }}>
            <GlassCard className="p-6 md:p-8">
              <form onSubmit={onSubmit} className="space-y-5">
                <label className="block">
                  <span className="text-sm font-semibold">Full Name</span>
                  <Input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Alex Johnson" />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Username</span>
                  <Input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. neon_fox" />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Email</span>
                  <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="alex@domain.com" />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Password</span>
                  <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
                </label>

                {error ? <div className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div> : null}

                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? 'Creating account…' : 'Register'}
                </Button>

                <div className="text-sm text-white/60">
                  Already have an account?{' '}
                  <a href="/login" className="text-neon-cyan/90 hover:underline">Login</a>
                </div>
              </form>
            </GlassCard>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

