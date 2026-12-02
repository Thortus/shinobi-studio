import { NextRequest, NextResponse } from 'next/server';

/**
 * Optional Cloud Render endpoint (Remotion Lambda / dedicated FFmpeg worker) for 4K/8K background jobs.
 * When REMOTION_LAMBDA_FUNCTION_NAME or EXPORT_WORKER_URL is not configured,
 * tells the client cleanly to use the built-in instant browser exporter.
 */
export async function POST(req: NextRequest) {
  try {
    const { resolution, format, props } = await req.json();
    const workerUrl = process.env.EXPORT_WORKER_URL;

    if (!workerUrl) {
      return NextResponse.json({
        mode: 'client',
        message:
          'Using built-in instant browser exporter. Set EXPORT_WORKER_URL in .env.local to offload 4K/8K renders to a cloud worker.',
      });
    }

    const res = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.EXPORT_WORKER_TOKEN
          ? { Authorization: `Bearer ${process.env.EXPORT_WORKER_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ resolution, format, props }),
    });

    if (!res.ok) {
      return NextResponse.json({ mode: 'client', message: 'Cloud worker unavailable, falling back to browser export.' });
    }

    const data = await res.json();
    return NextResponse.json({ mode: 'cloud', ...data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Export request failed' },
      { status: 500 }
    );
  }
}
