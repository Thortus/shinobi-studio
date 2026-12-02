'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Sparkles, ArrowRight } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      const from = searchParams.get('from') || '/dashboard';
      setLoading(false);
      router.push(from);
      return;
    } else {
      setError('Invalid workspace password');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B090C] text-[#F5F2F7] relative overflow-hidden flex items-center justify-center p-6">
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[360px] rounded-full bg-[#A52A3A]/12 blur-[120px]" />

      <div className="relative z-10 bg-[#141016] rounded-3xl shadow-2xl border border-white/10 p-8 sm:p-10 w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#A52A3A] to-[#591522] flex items-center justify-center shadow-lg shadow-[#A52A3A]/25 border border-white/15 mb-4">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">ShinobiRise Studio</h1>
          <p className="text-[#9E95A6] text-xs uppercase tracking-[0.2em] font-mono mt-1">
            Private Workspace
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="relative">
            <Lock className="w-4 h-4 text-[#9E95A6] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Workspace password"
              autoFocus
              className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-[#0B090C] border border-white/10 text-white placeholder-[#9E95A6]/60 text-sm focus:outline-none focus:border-[#A52A3A] focus:ring-2 focus:ring-[#A52A3A]/25 transition"
            />
          </div>

          {error && (
            <p className="text-rose-400 text-xs text-center bg-rose-500/10 border border-rose-500/20 py-2 rounded-xl">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-40 text-white font-semibold py-3.5 rounded-2xl transition-all flex items-center justify-center gap-2 text-sm shadow-lg shadow-[#A52A3A]/20 cursor-pointer"
          >
            {loading ? 'Entering Studio…' : 'Enter Studio'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
