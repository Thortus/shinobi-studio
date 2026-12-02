import { NextResponse } from 'next/server';
import { listLocalVideos } from '@/lib/server/local-db';
import { getSupabaseAdmin } from '@/lib/server/supabase-admin';

export async function GET() {
  const localRows = listLocalVideos();
  let remoteRows: Record<string, unknown>[] = [];

  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb
        .from('videos')
        .select('*')
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) remoteRows = data;
    }
  } catch {
    // Supabase offline/paused — return local rows cleanly
  }

  const seen = new Set<string>();
  const merged = [...localRows, ...remoteRows].filter((item) => {
    const id = String((item as { id?: string }).id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  merged.sort(
    (a, b) =>
      new Date(String((b as { created_at?: string }).created_at || 0)).getTime() -
      new Date(String((a as { created_at?: string }).created_at || 0)).getTime()
  );

  return NextResponse.json(merged);
}
