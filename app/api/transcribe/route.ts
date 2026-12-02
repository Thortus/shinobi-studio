import { NextRequest, NextResponse } from 'next/server';
import { CaptionWord } from '@/lib/types/edit';

/**
 * Generates word-level timestamped captions.
 * - If OPENAI_API_KEY is configured, transcribes via Whisper (verbose_json, word timestamps).
 * - Otherwise falls back cleanly to pacing words from a provided script or VTT text.
 */
export async function POST(req: NextRequest) {
  try {
    const { videoUrl, scriptText, durationSec = 30, fps = 30 } = await req.json();

    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey && videoUrl) {
      const mediaRes = await fetch(videoUrl);
      if (mediaRes.ok) {
        const blob = await mediaRes.blob();
        const form = new FormData();
        form.append('file', blob, 'recording.webm');
        form.append('model', 'whisper-1');
        form.append('response_format', 'verbose_json');
        form.append('timestamp_granularities[]', 'word');

        const whisperRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${openaiKey}` },
          body: form,
        });

        if (whisperRes.ok) {
          const data = await whisperRes.json();
          const words: CaptionWord[] = (data.words || []).map(
            (w: { word: string; start: number; end: number }) => ({
              text: w.word,
              startFrame: Math.max(0, Math.round(w.start * fps)),
              endFrame: Math.max(1, Math.round(w.end * fps)),
            })
          );
          return NextResponse.json({ source: 'whisper', words });
        }
      }
    }

    // Fallback: pace provided script text evenly across duration
    const cleanText = String(scriptText || '').trim();
    if (!cleanText) {
      return NextResponse.json(
        {
          source: 'none',
          words: [],
          message:
            'Add OPENAI_API_KEY to .env.local for automatic Whisper transcription, or paste your script text to sync captions locally.',
        },
        { status: 200 }
      );
    }

    const tokens = cleanText.split(/\s+/).filter(Boolean);
    const totalFrames = Math.max(fps, Math.round(durationSec * fps));
    const perWord = Math.max(4, Math.floor(totalFrames / Math.max(1, tokens.length)));
    const words: CaptionWord[] = tokens.map((text, idx) => ({
      text,
      startFrame: idx * perWord,
      endFrame: Math.min(totalFrames, (idx + 1) * perWord),
    }));

    return NextResponse.json({ source: 'script-local', words });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Transcription error' },
      { status: 500 }
    );
  }
}
