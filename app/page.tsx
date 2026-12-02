import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

export const metadata: Metadata = {
  title: 'ShinobiRise Studio',
  description: 'AI-powered video studio for real estate agents and content creators.',
};

export default function Home() {
  return (
    <main className="min-h-screen bg-[#0B090C] text-[#F5F2F7] relative overflow-hidden flex flex-col items-center justify-center px-6 py-16">
      {/* Ambient crimson glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[420px] rounded-full bg-[#A52A3A]/15 blur-[130px]" />

      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center">
        <a href="https://shinobirise.com" className="mb-10 inline-flex items-center gap-3 group">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#A52A3A] to-[#591522] flex items-center justify-center shadow-xl shadow-[#A52A3A]/25 border border-white/15">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="text-left leading-tight">
            <span className="text-lg font-bold tracking-tight text-white block">ShinobiRise</span>
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#9E95A6] font-mono">Studio</span>
          </div>
        </a>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141016] border border-white/10 text-xs text-[#9E95A6] mb-6">
          <span className="w-1.5 h-1.5 rounded-full bg-[#A52A3A]" />
          Next-Gen Video Production &amp; Audit Studio
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] mb-5">
          Elevate your brand with{' '}
          <span className="text-[#A52A3A]">AI-powered video</span>
        </h1>

        <p className="text-base sm:text-lg text-[#9E95A6] leading-relaxed max-w-md mb-10">
          ShinobiRise Studio helps real estate agents and content creators produce
          luxury-grade video — without the production team.
        </p>

        <div className="w-full max-w-md flex flex-col gap-3.5">
          <a
            href="https://calendly.com/drcabrerap/30min"
            className="flex items-center justify-between bg-[#A52A3A] hover:bg-[#C03547] text-white px-6 py-4 rounded-2xl font-semibold text-sm sm:text-base transition-all shadow-lg shadow-[#A52A3A]/25"
          >
            <span>Book a Free Strategy Call</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </a>

          <a
            href="https://shinobirise.com/realty"
            className="flex items-center justify-between bg-[#141016] hover:bg-[#1D1720] border border-white/10 hover:border-[#A52A3A]/50 text-white px-6 py-4 rounded-2xl transition-all text-left"
          >
            <div>
              <span className="block font-semibold text-sm">For Real Estate Agents</span>
              <span className="block text-xs text-[#9E95A6] mt-0.5">
                Listing videos, market updates &amp; more
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9E95A6] shrink-0" />
          </a>

          <a
            href="https://shinobirise.com/creators"
            className="flex items-center justify-between bg-[#141016] hover:bg-[#1D1720] border border-white/10 hover:border-[#A52A3A]/50 text-white px-6 py-4 rounded-2xl transition-all text-left"
          >
            <div>
              <span className="block font-semibold text-sm">For Creators</span>
              <span className="block text-xs text-[#9E95A6] mt-0.5">
                Short-form video, brand content &amp; reels
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9E95A6] shrink-0" />
          </a>
        </div>

        <div className="mt-12 flex items-center gap-4 text-xs text-[#9E95A6]/60">
          <span>© 2026 ShinobiRise. All rights reserved.</span>
          <span>·</span>
          <Link href="/login" className="hover:text-white transition-colors">
            Studio Login
          </Link>
        </div>
      </div>
    </main>
  );
}
