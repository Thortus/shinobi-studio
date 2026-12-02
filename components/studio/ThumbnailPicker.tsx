'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { persistVideoMeta } from '@/lib/storage/video-meta';
import { Camera, Check, Sparkles, Upload } from 'lucide-react';

interface ThumbnailPickerProps {
  videoId: string;
  videoUrl: string;
  title: string;
  currentFrame: number;
  currentThumbnailUrl: string | null;
  onThumbnailSaved: (url: string) => void;
}

export function ThumbnailPicker({
  videoId,
  videoUrl,
  title,
  currentFrame,
  currentThumbnailUrl,
  onThumbnailSaved,
}: ThumbnailPickerProps) {
  const [capturing, setCapturing] = useState(false);
  const [showTitleBadge, setShowTitleBadge] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const uploadBlobAndSave = async (blob: Blob, ext: 'jpg' | 'png') => {
    let publicUrl = '';
    try {
      const signRes = await fetch('/api/sign-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: `${title}-thumb`, ext }),
      });
      if (signRes.ok) {
        const { fileName, token, publicUrl: supaUrl } = await signRes.json();
        const { error: upErr } = await supabase.storage
          .from('videos')
          .uploadToSignedUrl(fileName, token, blob, {
            contentType: ext === 'png' ? 'image/png' : 'image/jpeg',
          });
        if (!upErr) publicUrl = supaUrl;
      }
    } catch {
      // fallback below
    }

    if (!publicUrl) {
      const form = new FormData();
      form.append('file', blob, `thumb.${ext}`);
      form.append('title', `${title}-thumb`);
      form.append('ext', ext);
      const localRes = await fetch('/api/local-upload', { method: 'POST', body: form });
      if (!localRes.ok) throw new Error('Thumbnail upload failed');
      const data = await localRes.json();
      publicUrl = data.publicUrl;
    }

    await persistVideoMeta(videoId, { thumbnail_url: publicUrl });
    onThumbnailSaved(publicUrl);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const handleCaptureCurrentFrame = async () => {
    setCapturing(true);
    setError('');
    try {
      const vid = document.createElement('video');
      vid.crossOrigin = 'anonymous';
      vid.src = videoUrl;
      vid.muted = true;
      vid.playsInline = true;

      await new Promise<void>((resolve, reject) => {
        vid.onloadeddata = () => resolve();
        vid.onerror = () => reject(new Error('Could not load video frame'));
      });

      const targetTime = Math.min(
        Math.max(0, currentFrame / 30),
        Math.max(0, (vid.duration || 1) - 0.1)
      );
      vid.currentTime = targetTime;
      await new Promise<void>((resolve) => {
        vid.onseeked = () => resolve();
      });

      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d')!;

      // Draw crisp cover frame
      ctx.fillStyle = '#0B090C';
      ctx.fillRect(0, 0, 1280, 720);
      ctx.drawImage(vid, 0, 0, 1280, 720);

      if (showTitleBadge && title.trim()) {
        // Sleek ShinobiRise bottom gradient + title pill
        const grad = ctx.createLinearGradient(0, 500, 0, 720);
        grad.addColorStop(0, 'rgba(11,9,12,0)');
        grad.addColorStop(1, 'rgba(11,9,12,0.88)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 500, 1280, 220);

        ctx.fillStyle = '#A52A3A';
        ctx.beginPath();
        ctx.roundRect(48, 560, 170, 34, 999);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 16px sans-serif';
        ctx.fillText('SHINOBIRISE', 72, 583);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 42px sans-serif';
        ctx.fillText(title.slice(0, 44), 48, 652);
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (!blob) throw new Error('Failed to encode thumbnail');

      await uploadBlobAndSave(blob, 'jpg');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thumbnail capture failed');
    } finally {
      setCapturing(false);
    }
  };

  const handleUploadCustom = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCapturing(true);
    setError('');
    try {
      const ext = file.type.includes('png') ? 'png' : 'jpg';
      await uploadBlobAndSave(file, ext);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1.5">
        <Camera className="w-3.5 h-3.5 text-[#A52A3A]" />
        Video Thumbnail (Dashboard &amp; Share Card)
      </span>

      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-[#0B090C] border border-white/10 flex items-center justify-center">
        {currentThumbnailUrl ? (
          <img src={currentThumbnailUrl} alt="Thumbnail preview" className="w-full h-full object-cover" />
        ) : (
          <span className="text-[11px] text-[#9E95A6]">No thumbnail selected yet</span>
        )}
      </div>

      <label className="flex items-center justify-between text-xs text-white cursor-pointer">
        <span>Include ShinobiRise Title Badge</span>
        <input
          type="checkbox"
          checked={showTitleBadge}
          onChange={(e) => setShowTitleBadge(e.target.checked)}
          className="accent-[#A52A3A]"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCaptureCurrentFrame}
          disabled={capturing}
          className="py-2.5 px-3 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {saved ? (
            <>
              <Check className="w-3.5 h-3.5" /> Saved!
            </>
          ) : capturing ? (
            <>
              <Sparkles className="w-3.5 h-3.5 animate-spin" /> Capturing…
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5" /> Capture Frame ({Math.floor(currentFrame / 30)}s)
            </>
          )}
        </button>

        <label className="py-2.5 px-3 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          Upload Image
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadCustom} className="hidden" />
        </label>
      </div>

      {error && <p className="text-[11px] text-rose-400">{error}</p>}
    </div>
  );
}
