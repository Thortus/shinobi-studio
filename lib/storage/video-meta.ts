import { supabase } from '@/lib/supabase';

export interface LocalVideoMeta {
  folder?: string;
  tags?: string[];
  thumbnail_url?: string;
}

const META_KEY = 'shinobi_video_meta_v1';
const FOLDERS_KEY = 'shinobi_custom_folders_v1';

export const DEFAULT_FOLDERS = ['General', 'IG Audits', 'Real Estate', 'Creators', 'Internal'];

export function loadAllLocalMeta(): Record<string, LocalVideoMeta> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(META_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveLocalMeta(videoId: string, patch: LocalVideoMeta) {
  if (typeof window === 'undefined') return;
  const all = loadAllLocalMeta();
  all[videoId] = { ...(all[videoId] || {}), ...patch };
  window.localStorage.setItem(META_KEY, JSON.stringify(all));
}

export function loadCustomFolders(): string[] {
  if (typeof window === 'undefined') return DEFAULT_FOLDERS;
  try {
    const extra = JSON.parse(window.localStorage.getItem(FOLDERS_KEY) || '[]');
    if (!Array.isArray(extra)) return DEFAULT_FOLDERS;
    return Array.from(new Set([...DEFAULT_FOLDERS, ...extra]));
  } catch {
    return DEFAULT_FOLDERS;
  }
}

export function addCustomFolder(name: string): string[] {
  const clean = name.trim();
  if (!clean) return loadCustomFolders();
  const next = Array.from(new Set([...loadCustomFolders(), clean]));
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      FOLDERS_KEY,
      JSON.stringify(next.filter((f) => !DEFAULT_FOLDERS.includes(f)))
    );
  }
  return next;
}

/**
 * Persists folder/tags/thumbnail to localStorage immediately AND best-effort to Supabase.
 */
export async function persistVideoMeta(videoId: string, patch: LocalVideoMeta) {
  saveLocalMeta(videoId, patch);
  try {
    await fetch(`/api/videos/${videoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  } catch {
    // Already persisted in localStorage
  }
}
