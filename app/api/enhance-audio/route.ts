import { NextRequest, NextResponse } from 'next/server';

/**
 * Optional Studio AI Voice Isolation endpoint.
 * Uses ElevenLabs Audio Isolation when ELEVENLABS_API_KEY is configured;
 * otherwise returns a clean indicator to use the built-in Broadcast Mastering chain.
 */
export async function POST(req: NextRequest) {
  try {
    const { videoUrl } = await req.json();
    const apiKey = process.env.ELEVENLABS_API_KEY;

    if (!apiKey) {
      return NextResponse.json({
        mode: 'local-broadcast',
        message:
          'Built-in Broadcast Mastering (-14 LUFS + HPF + EQ + Compressor + Limiter) is active. Add ELEVENLABS_API_KEY to .env.local to unlock cloud AI Voice Isolation.',
      });
    }

    if (!videoUrl) {
      return NextResponse.json({ error: 'videoUrl required' }, { status: 400 });
    }

    const mediaRes = await fetch(videoUrl);
    if (!mediaRes.ok) {
      return NextResponse.json({ error: 'Could not fetch source media' }, { status: 400 });
    }
    const blob = await mediaRes.blob();

    const form = new FormData();
    form.append('audio', blob, 'source.webm');

    const elRes = await fetch('https://api.elevenlabs.io/v1/audio-isolation', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey },
      body: form,
    });

    if (!elRes.ok) {
      return NextResponse.json(
        { mode: 'local-broadcast', message: 'Cloud isolation unavailable; using local Broadcast Mastering.' },
        { status: 200 }
      );
    }

    const outBuffer = await elRes.arrayBuffer();
    const base64 = Buffer.from(outBuffer).toString('base64');
    return NextResponse.json({
      mode: 'elevenlabs',
      audioDataUrl: `data:audio/mpeg;base64,${base64}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Audio enhance failed' },
      { status: 500 }
    );
  }
}
