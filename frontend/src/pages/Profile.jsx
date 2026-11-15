import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchProfile } from '../api/profile';
import { GlassCard } from '../components/GlassCard.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';

export function Profile() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await fetchProfile();
        if (mounted) setUser(u);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Account" title="User Profile" subtitle="Your identity and platform role." />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <GlassCard className="p-6 sm:p-8">
          {loading ? (
            <div className="text-white/60">Loading profile…</div>
          ) : user ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-white/60">Username</div>
                <div className="mt-2 text-xl font-black">{user.username}</div>
              </div>
              <div>
                <div className="text-xs text-white/60">Email</div>
                <div className="mt-2 text-xl font-black">{user.email}</div>
              </div>
              <div>
                <div className="text-xs text-white/60">Role</div>
                <div className="mt-2 text-xl font-black text-neon-purple">{user.role}</div>
              </div>
              <div>
                <div className="text-xs text-white/60">Member since</div>
                <div className="mt-2 text-xl font-black">{new Date(user.createdAt).toLocaleDateString()}</div>
              </div>
            </div>
          ) : (
            <div className="text-white/60">No user data.</div>
          )}
        </GlassCard>
      </motion.div>
    </div>
  );
}

