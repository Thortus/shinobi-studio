import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import {
  deleteLocalVideo,
  getLocalVideo,
  updateLocalVideo,
} from '@/lib/server/local-db';
import { getSupabaseAdmin } from '@/lib/server/supabase-admin';

function collectFilePaths(record: {
  video_url?: string | null;
  webcam_url?: string | null;
  thumbnail_url?: string | null;
  edit_props?: Record<string, unknown> | null;
}) {
  const urls = [
    record.video_url,
    record.webcam_url,
    record.thumbnail_url,
    typeof record.edit_props?.bgMusicUrl === 'string' ? record.edit_props.bgMusicUrl : null,
  ].filter((u): u is string => Boolean(u));

  const supabaseFiles = new Set<string>();
  const localFiles = new Set<string>();

  for (const url of urls) {
    if (url.startsWith('/uploads/')) {
      const base = path.basename(url);
      if (base) localFiles.add(base);
    } else if (url.includes('/storage/v1/object/public/videos/')) {
      const filePart = decodeURIComponent(url.split('/storage/v1/object/public/videos/')[1] || '').split('?')[0];
      if (filePart) {
        supabaseFiles.add(filePart);
        if (/\.(webm|mp4)$/i.test(filePart)) {
          supabaseFiles.add(filePart.replace(/\.(webm|mp4)$/i, '.vtt'));
        }
      }
    }
  }

  return {
    supabaseFiles: Array.from(supabaseFiles),
    localFiles: Array.from(localFiles),
  };
}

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
  const localRecord = getLocalVideo(id);
  const removedStorage: string[] = [];
  const removedLocal: string[] = [];

  // 1. Clean up local uploads if this was a local recording
  if (localRecord) {
    const { localFiles } = collectFilePaths(localRecord);
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    for (const fname of localFiles) {
      const fullPath = path.join(uploadsDir, path.basename(fname));
      try {
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
          removedLocal.push(fname);
        }
      } catch {
        // Ignore individual unlink failure
      }
    }
    deleteLocalVideo(id);
  }

  // 2. Clean up Supabase Storage (webm, webcam, thumbnail, vtt, bgMusic) & DB rows using SECRET_KEYS_SUPABASE
  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data: remoteRecord } = await sb
        .from('videos')
        .select('video_url, webcam_url, thumbnail_url, edit_props')
        .eq('id', id)
        .single();

      if (remoteRecord) {
        const { supabaseFiles } = collectFilePaths(remoteRecord);
        if (supabaseFiles.length > 0) {
          const { error: storageErr } = await sb.storage.from('videos').remove(supabaseFiles);
          if (!storageErr) removedStorage.push(...supabaseFiles);
        }
      }

      // Delete dependent rows + parent video row
      await sb.from('video_edits').delete().eq('video_id', id);
      await sb.from('video_reactions').delete().eq('video_id', id);
      await sb.from('videos').delete().eq('id', id);
    }
  } catch {
    // Ignore if Supabase offline
  }

  return NextResponse.json({
    ok: true,
    removedStorage,
    removedLocal,
  });
}
