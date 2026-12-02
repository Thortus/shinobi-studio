import { NextRequest, NextResponse } from 'next/server';
import { createLocalVideo } from '@/lib/server/local-db';
import { getSupabaseAdmin } from '@/lib/server/supabase-admin';

export async function POST(req: NextRequest) {
  const { title, fileName, publicUrl: passedPublicUrl, webcamFileName, webcamPublicUrl, duration, markers } =
    await req.json();

  if (!title || (!fileName && !passedPublicUrl)) {
    return NextResponse.json({ error: 'title and fileName required' }, { status: 400 });
  }

  const isLocalUpload = Boolean(passedPublicUrl && String(passedPublicUrl).startsWith('/uploads/'));

  if (!isLocalUpload) {
    try {
      const admin = getSupabaseAdmin();
      if (!admin) throw new Error('Supabase not configured');

      const publicUrl =
        passedPublicUrl || admin.storage.from('videos').getPublicUrl(fileName).data.publicUrl;
      const webcamUrl =
        webcamPublicUrl ||
        (webcamFileName
          ? admin.storage.from('videos').getPublicUrl(webcamFileName).data.publicUrl
          : null);

      const fullPayload: Record<string, unknown> = {
        title,
        video_url: publicUrl,
        duration: duration || 0,
      };
      if (webcamUrl) fullPayload.webcam_url = webcamUrl;
      if (Array.isArray(markers) && markers.length > 0) fullPayload.markers = markers;

      let { data, error } = await admin.from('videos').insert(fullPayload).select().single();
      if (error && (webcamUrl || markers)) {
        const fallback = await admin
          .from('videos')
          .insert({ title, video_url: publicUrl, duration: duration || 0 })
          .select()
          .single();
        data = fallback.data;
        error = fallback.error;
      }

      if (!error && data) {
        return NextResponse.json({ ...data, webcam_url: webcamUrl ?? data?.webcam_url ?? null });
      }
    } catch {
      // Fall through to local DB
    }
  }

  // Never silently write to ephemeral filesystem in Vercel production
  if (process.env.VERCEL) {
    return NextResponse.json(
      {
        error:
          'Supabase database is temporarily unreachable in production. Please download your .webm backup and retry once Supabase recovers.',
      },
      { status: 503 }
    );
  }

  // Local-first fallback for localhost development when Supabase is paused/offline
  const localRow = createLocalVideo({
    title,
    video_url: passedPublicUrl || `/uploads/${fileName}`,
    webcam_url: webcamPublicUrl || (webcamFileName ? `/uploads/${webcamFileName}` : null),
    duration: duration || 0,
    markers: Array.isArray(markers) ? markers : [],
  });

  return NextResponse.json(localRow);
}
