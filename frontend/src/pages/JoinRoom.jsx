import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { joinRoom } from '../api/rooms';
import { GlassCard } from '../components/GlassCard.jsx';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { SectionHeader } from '../components/SectionHeader.jsx';

const clean = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export function JoinRoom() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(() => clean(params.get('code') || ''));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setJoining(true);
    setError(null);
    try {
      const room = await joinRoom(code);
      navigate(`/room/${room.code}`);
    } catch (err) {
      setError(err?.message || 'Could not join that room');
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 lg:px-8 py-12">
      <SectionHeader kicker="Human vs Human" title="Join a room" subtitle="Enter the 6-character code your friend shared with you." />
      <GlassCard className="p-6">
        <form onSubmit={onSubmit} className="space-y-4">
          <label htmlFor="room-code" className="block text-sm font-semibold">
            Room code
          </label>
          <Input
            id="room-code"
            value={code}
            onChange={(e) => setCode(clean(e.target.value))}
            placeholder="e.g. K7Q2XM"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="text-center text-2xl font-black tracking-[0.4em] uppercase"
            maxLength={6}
            autoFocus
          />
          {error ? <div className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl p-3">{error}</div> : null}
          <Button type="submit" className="w-full" disabled={code.length !== 6 || joining}>
            {joining ? 'Joining…' : 'Join debate'}
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
