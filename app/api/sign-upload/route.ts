import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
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
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secretKey = process.env.SECRET_KEYS_SUPABASE;

    if (!url || (!anonKey && !secretKey)) {
      return NextResponse.json(
        { error: 'Missing Supabase environment variables in .env.local' },
        { status: 500 }
      );
    }

    const { title, ext } = await req.json();
    if (!ext || !ALLOWED_EXTS.has(String(ext).toLowerCase())) {
      return NextResponse.json(
        { error: `ext must be one of: ${[...ALLOWED_EXTS].join(', ')}` },
        { status: 400 }
      );
    }

    const slug = safeSlug(title || 'video');
    const fileName = `${slug}-${Date.now()}-${randomUUID()}.${String(ext).toLowerCase()}`;

    // Try anon key first (works with public storage policies), fall back to secret key if needed
    let client = createClient(url, anonKey || secretKey!);
    let res = await client.storage.from('videos').createSignedUploadUrl(fileName);

    if (res.error && secretKey && anonKey) {
      client = createClient(url, secretKey);
      res = await client.storage.from('videos').createSignedUploadUrl(fileName);
    }

    if (res.error || !res.data) {
      return NextResponse.json(
        { error: res.error?.message || 'Supabase createSignedUploadUrl failed' },
        { status: 500 }
      );
    }

    const {
      data: { publicUrl },
    } = client.storage.from('videos').getPublicUrl(fileName);

    return NextResponse.json({
      signedUrl: res.data.signedUrl,
      token: res.data.token,
      fileName,
      publicUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'sign-upload error' },
      { status: 500 }
    );
  }
}
