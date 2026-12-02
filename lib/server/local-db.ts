import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

export interface LocalVideoRecord {
  id: string;
  title: string;
  video_url: string;
  webcam_url?: string | null;
  thumbnail_url?: string | null;
  folder?: string | null;
  tags?: string[] | null;
  views: number;
  duration: number;
  is_enhanced?: boolean;
  markers?: unknown[];
  edit_props?: Record<string, unknown> | null;
  cta_label?: string | null;
  cta_url?: string | null;
  created_at: string;
  source?: 'local' | 'supabase';
}

const DB_PATH = path.join(process.cwd(), '.local-studio-db.json');

function readAll(): LocalVideoRecord[] {
  try {
    if (!fs.existsSync(DB_PATH)) return [];
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(rows: LocalVideoRecord[]) {
  fs.writeFileSync(DB_PATH, JSON.stringify(rows, null, 2), 'utf-8');
}

export function listLocalVideos(): LocalVideoRecord[] {
  return readAll().sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function getLocalVideo(id: string): LocalVideoRecord | null {
  return readAll().find((v) => v.id === id) || null;
}

export function createLocalVideo(input: {
  title: string;
  video_url: string;
  webcam_url?: string | null;
  duration?: number;
  markers?: unknown[];
}): LocalVideoRecord {
  const rows = readAll();
  const row: LocalVideoRecord = {
    id: randomUUID(),
    title: input.title,
    video_url: input.video_url,
    webcam_url: input.webcam_url ?? null,
    thumbnail_url: null,
    folder: 'General',
    tags: [],
    views: 0,
    duration: input.duration || 0,
    is_enhanced: false,
    markers: input.markers || [],
    edit_props: null,
    created_at: new Date().toISOString(),
    source: 'local',
  };
  writeAll([row, ...rows]);
  return row;
}

export function updateLocalVideo(
  id: string,
  patch: Partial<LocalVideoRecord>
): LocalVideoRecord | null {
  const rows = readAll();
  const idx = rows.findIndex((v) => v.id === id);
  if (idx === -1) return null;
  rows[idx] = { ...rows[idx], ...patch };
  writeAll(rows);
  return rows[idx];
}

export function deleteLocalVideo(id: string): boolean {
  const rows = readAll();
  const next = rows.filter((v) => v.id !== id);
  if (next.length === rows.length) return false;
  writeAll(next);
  return true;
}
