import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../components/Button.jsx';
import { GlassCard } from '../components/GlassCard.jsx';
import { Input } from '../components/Input.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { returnPath } from './Login.jsx';
import { SocialSignIn } from '../components/SocialSignIn.jsx';

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await register({ fullName, username, email, password, acceptTerms: agree });
      navigate(returnPath(location.state), { replace: true });
    } catch (err) {
      const fe = err?.data?.details?.fieldErrors;
      const first = fe && Object.values(fe).find((v) => v?.length);
      setError(first?.[0] || err?.message || 'Registration failed');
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
                <div className="mt-3 text-3xl font-black">Get placement-ready</div>
                <div className="mt-3 text-white/70 leading-relaxed">Aptitude practice, timed mock exams, a coding round and AI mock interviews, plus debates to sharpen how you speak.</div>
                <div className="mt-5 text-xs text-white/60">Free. Your data stays yours: export or delete it any time.</div>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        <div className="lg:col-span-7">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.05 }}>
            <GlassCard className="p-6 md:p-8">
              <div className="mb-5"><SocialSignIn mode="register" next={returnPath(location.state)} /></div>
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
                  <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} />
                </label>

                <label className="flex items-start gap-2 text-sm text-white/75">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#E8A06A]" required />
                  <span>
                    I agree to the <Link to="/terms" className="underline underline-offset-2" target="_blank">Terms</Link> and <Link to="/privacy" className="underline underline-offset-2" target="_blank">Privacy Policy</Link>, including that answers I submit to AI features are processed by Google Gemini.
                  </span>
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

