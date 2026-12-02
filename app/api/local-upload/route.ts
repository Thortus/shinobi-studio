import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const ALLOWED_EXTS = new Set([
  'webm',
  'mp4',
  'mov',
  'mkv',
  'vtt',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'mp3',
  'wav',
  'm4a',
  'ogg',
]);

function safeSlug(title: string): string {
  return title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'video';
}

export async function POST(req: NextRequest) {
  if (process.env.VERCEL) {
    return NextResponse.json(
      {
        error:
          'Cloud upload (Supabase) is temporarily unreachable in production. Local disk fallback is disabled on Vercel — download your .webm backup below so you do not lose your recording.',
      },
      { status: 503 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get('file') as File | null;
    const title = String(form.get('title') || 'recording');
    const rawExt = String(form.get('ext') || 'webm').toLowerCase();
    const ext = ALLOWED_EXTS.has(rawExt) ? rawExt : 'webm';

    if (!file) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const fileName = `${safeSlug(title)}-${Date.now()}-${randomUUID()}.${ext}`;
    const destPath = path.join(uploadsDir, fileName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(destPath, buffer);

    return NextResponse.json({
      fileName,
      publicUrl: `/uploads/${fileName}`,
      storage: 'local',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Local upload failed' },
      { status: 500 }
    );
  }
}
