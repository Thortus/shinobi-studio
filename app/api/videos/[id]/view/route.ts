import { NextRequest, NextResponse } from 'next/server';
import { getLocalVideo, updateLocalVideo } from '@/lib/server/local-db';
import { getSupabaseAdmin } from '@/lib/server/supabase-admin';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: 'Missing video id' }, { status: 400 });
  }

  const local = getLocalVideo(id);
  if (local) {
    const nextViews = (local.views || 0) + 1;
    updateLocalVideo(id, { views: nextViews });
    return NextResponse.json({ ok: true, views: nextViews });
  }

  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('videos')
        .select('views')
        .eq('id', id)
        .single();

      if (!error && data) {
        const nextViews = (data.views || 0) + 1;
        await sb.from('videos').update({ views: nextViews }).eq('id', id);
        return NextResponse.json({ ok: true, views: nextViews });
      }
    }
  } catch {
    // Supabase unreachable
  }

  return NextResponse.json({ error: 'Video not found' }, { status: 404 });
}
