'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  LayoutGrid,
  Video,
  Wand2,
  Sliders,
  LogOut,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';

interface StudioShellProps {
  children: React.ReactNode;
  fullWidth?: boolean;
  rightSlot?: React.ReactNode;
}

const THEME_KEY = 'shinobi_studio_theme';

export function StudioShell({ children, fullWidth = false, rightSlot }: StudioShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [latestVideoId, setLatestVideoId] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_KEY);
    const initial = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.setAttribute('data-theme', initial);

    // Fetch latest video id via unified /api/videos (works both online & local-first)
    fetch('/api/videos')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data[0]?.id) setLatestVideoId(data[0].id);
      })
      .catch(() => {});
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem(THEME_KEY, next);
  };

  const handleLogout = async () => {
    await fetch('/api/auth', { method: 'DELETE' });
    router.push('/login');
  };

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutGrid, match: '/dashboard' },
    { href: '/record', label: 'Record', icon: Video, match: '/record' },
    {
      href: latestVideoId ? `/edit/${latestVideoId}` : '/dashboard',
      label: 'Studio Editor',
      icon: Wand2,
      match: '/edit',
    },
    { href: '/enhance', label: 'Audio Lab', icon: Sliders, match: '/enhance' },
  ];

  return (
    <div className="min-h-screen bg-[#0B090C] text-[#F5F2F7] flex flex-col selection:bg-[#A52A3A]/40">
      <header className="sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#0B090C]/85 backdrop-blur-xl">
        <div className={`${fullWidth ? 'px-5' : 'max-w-7xl mx-auto px-6'} h-full flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#A52A3A] to-[#591522] flex items-center justify-center shadow-lg shadow-[#A52A3A]/20 border border-white/10">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="leading-tight">
                <span className="font-semibold tracking-tight text-sm text-white block">
                  ShinobiRise
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#9E95A6] font-mono">
                  Studio
                </span>
              </div>
            </Link>

            <nav className="hidden sm:flex items-center gap-1 bg-[#141016] p-1 rounded-xl border border-white/[0.08]">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.match || pathname.startsWith(`${item.match}/`);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#A52A3A] text-white shadow-sm shadow-[#A52A3A]/30'
                        : 'text-[#9E95A6] hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {rightSlot}

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[#141016] hover:bg-[#1D1720] border border-white/[0.08] text-[#9E95A6] hover:text-white transition cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-[#9E95A6] hover:text-white hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
