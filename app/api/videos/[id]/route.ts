import { NextRequest, NextResponse } from 'next/server';
import {
  deleteLocalVideo,
  getLocalVideo,
  updateLocalVideo,
} from '@/lib/server/local-db';
import { getSupabaseAdmin } from '@/lib/server/supabase-admin';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const local = getLocalVideo(id);
  if (local) return NextResponse.json(local);

  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb.from('videos').select('*').eq('id', id).single();
      if (data) {
        const { data: edits } = await sb
          .from('video_edits')
          .select('*')
          .eq('video_id', id)
          .order('created_at', { ascending: false })
          .limit(1);
        return NextResponse.json({
          ...data,
          edit_props: edits?.[0]?.props || data.edit_props || null,
        });
      }
    }
  } catch {
    // Supabase unreachable
  }

  return NextResponse.json({ error: 'Video not found' }, { status: 404 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();

  const updatedLocal = updateLocalVideo(id, body);

  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from('videos').update(body).eq('id', id);
      if (body.edit_props) {
        await sb
          .from('video_edits')
          .upsert({ video_id: id, props: body.edit_props }, { onConflict: 'video_id' });
      }
    }
  } catch {
    // Ignore if Supabase offline
  }

  if (updatedLocal) return NextResponse.json(updatedLocal);
  return NextResponse.json({ ok: true, id, ...body });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  deleteLocalVideo(id);

  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from('videos').delete().eq('id', id);
    }
  } catch {
    // Ignore if Supabase offline
  }

  return NextResponse.json({ ok: true });
}
