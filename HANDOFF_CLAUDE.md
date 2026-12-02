# ShinobiRise Studio v2 — Handoff Document for Claude

> **Project Location (Local):** `/Users/davidcabrera/workspace/shinobi-studio` *(NOT inside `shinobirise-system`; it lives in its own repo/folder)*  
> **GitHub Repo:** `https://github.com/Thortus/shinobi-studio.git` (branch `main`, latest commit `7bada51`)  
> **Live Production URL:** `https://studio.shinobirise.com` (also `https://shinobi-studio.vercel.app`)  
> **Vercel Project:** `shinobi-studio` (`prj_29odvogtaqDMjmCfRoaYUvjUo9U7`, org `team_iygvsmtU2vXwgfmP3qBQcyfr`)  
> **Supabase Project:** `Shadow Video Tool` (`bzwfqqqcuccmtdbmhgxt`, `https://bzwfqqqcuccmtdbmhgxt.supabase.co`)  
> **Decision Log:** `docs/DECISIONS.md`

---

## 1. Tech Stack & Runtime Conventions
- **Framework:** Next.js `16.2.4` (App Router + Turbopack), React `19.2.4`, TypeScript `5`, Tailwind CSS `v4`.
- **Video Engine:** Remotion `4.0.448` (`@remotion/player`, `@remotion/cli`).
- **Backend / DB / Storage:** Supabase (`@supabase/supabase-js`) + automatic local-first disk fallback (`public/uploads/` + `.local-studio-db.json`, both gitignored) when Supabase is unreachable.
- **Auth Middleware:** Migrated to Next.js 16 convention **`proxy.ts`** (exporting `proxy()`). Protects all routes except `/`, `/login`, `/v/*`, `/uploads/*`, `/api/auth`, and public `GET /api/videos/*`. Uses `ADMIN_PASSWORD` + HMAC cookie `studio_auth`.
- **Next.js Config:** `next.config.ts` sets `devIndicators: false` (hides the bottom-left `N` dev badge).

---

## 2. Current Feature Set (All Implemented & Deployed Live)

### A. Unified Design System ("ShinobiRise Obsidian Studio" + Light/Dark Mode)
- `app/globals.css`: Geist font active (`--font-geist-sans` / `--font-geist-mono`), Obsidian Dark (`#0B090C` / `#141016` / `#A52A3A`) + Light Mode (`html[data-theme="light"]` using attribute selectors safe against Tailwind v4/LightningCSS).
- `components/layout/StudioShell.tsx`: Persistent navigation (`Dashboard`, `Record`, `Studio Editor`, `Audio Lab`), Light/Dark toggle (persisted in `localStorage`), and Sign out.

### B. OBS-Grade Recorder (`components/Recorder.tsx`)
- **Live Scene Monitor & Switcher (`components/recorder/SceneSwitcher.tsx`):**
  - Hotkeys: `C` (toggle Cam Fullscreen ↔ Screen + Bubble), `S` (toggle Screen Only ↔ Screen + Bubble), `B` (Split 50/50), `1–4` direct scenes, `Z` (Zoom Marker), `Space` (Pause/Resume), `Double-Space` (Stop & Save).
  - Live clickable buttons during recording: `Pause (Space)`, `Stop & Save`, `Cam Fullscreen (C)`, `Screen Only (S)`, `Zoom Marker`.
  - Clean `3 → 2 → 1` countdown that hides completely + waits `260ms` before starting `MediaRecorder` so the countdown never appears in recordings.
- **Natural Webcam Framing (`lib/video/webcam-segmentation.ts`):**
  - True `object-fit: cover` crop (no 16:9 squashing), default `Face Zoom 1.25x`, `Vertical Frame` slider, `Studio Soft Light`, freely draggable camera bubble on preview canvas, plus background modes (`Normal`, `AI Blur`, `Remove BG` via lazy MediaPipe CDN, `Green Screen` chroma key).
- **Studio Mic Chain & VU Meter (`lib/audio/mic-chain.ts`, `components/recorder/AudioMeter.tsx`):**
  - Real-time Web Audio DSP: High-Pass (`90Hz`) → Low-Mid Scoop (`420Hz`) → Warmth → Presence (`3.8kHz`) → Compressor → Makeup Gain → gentle Noise Gate (`-62 dB`, `380ms` hold, `0.25` floor) → Brickwall Limiter (`-1.2 dB`).
- **Always-On-Top Floating Teleprompter (`lib/video/pip-teleprompter.ts`):**
  - Uses Chrome's native **Document Picture-in-Picture API** (`Float Over Apps (PiP)`) to float over Instagram, PDFs, Word, or any macOS app right below the camera without being recorded when sharing a Tab/Window. Includes Speed (`0.2x–3.0x`), Font Size, Play/Pause (`Space`), and Top controls.

### C. Chrome Extension v2 — Automatic Click Zoom & 3s-Hold Ultra Zoom (`chrome-extension/`)
- Loaded locally in Chrome via `chrome://extensions` (Load unpacked → `/Users/davidcabrera/workspace/shinobi-studio/chrome-extension`).
- `studio-bridge.js` auto-syncs `SHINOBI_RECORD_START` / `SHINOBI_RECORD_STOP` with `localhost:3000`, `studio.shinobirise.com`, and `shinobi-studio.vercel.app`.
- `content.js` + `background.js` capture clicks across all Chrome tabs & PDFs opened in Chrome:
  - Normal click (`< 1.5s`) → Smooth Zoom (`2.0x`) + Click Ripple.
  - Hold click (`≥ 1.5s`, e.g. 2–3s) → **Ultra Zoom (`4.5x`)** while held, smoothly returning to normal on release.

### D. Recordly-Style Studio Editor (`app/edit/[id]/page.tsx`)
- **Data Model (`lib/types/edit.ts`):** Backward-compatible `EditProps` + `normalizeEditProps()` supporting `canvasStyle` (Styled Frame vs. Full-Bleed, wallpapers/gradients, padding, radius, shadow, blur, `16:9`/`9:16`/`1:1`/`4:5`, `panX`/`panY`/`frameScale`), `crop` (true Crop-to-Fill), `zooms` (`1.2x–6.0x`), `clickEffects` (`ripple`/`ring`/`spotlight`), `speedRegions` (`0.5x–4x`), `webcamTrack` (zoom-reactive), `overlays` (`text`/`image`/`arrow`/`box`/`blur`), `audioProfile`, `bgMusicUrl`/`bgMusicVolume`, `captions`, `chapters`, `ctaLabel`/`ctaUrl`.
- **Remotion Composition (`remotion/MainComposition.tsx`, `remotion/utils/camera-math.ts`, `components/remotion/RemotionPlayer.tsx`):**
  - Pure GPU `scale3d`/`translate3d` virtual camera (zero audio stutter), proper `@remotion/player` v4 `addEventListener('frameupdate')` throttled ~12Hz, interactive click-to-set focal point (auto-seeks to peak zoom), visual zoom pins, and **Drag Screen on Preview** pan/reframe mode.
- **Multitrack Timeline (`components/studio/ManualTimeline.tsx`):** Lanes for Clips, Zooms/Ultra Zooms, Clicks, Speed Ramps, and Overlays + quick `+ Zoom 1.8x` / `+ Ultra 4.2x` / `Split Clip` buttons.
- **Undo/Redo & Shortcuts:** `Space` (play/pause), `S` (split), `Z`/`Shift+Z` (zoom/ultra zoom), `C` (click effect), `←/→` (seek), `Cmd+Z`/`Cmd+Shift+Z` (undo/redo), `Cmd+S` (save), `?` (shortcuts modal).
- **Thumbnail Picker (`components/studio/ThumbnailPicker.tsx`):** Capture any frame with optional ShinobiRise title badge or upload custom image.
- **Export Modal (`components/studio/ExportModal.tsx`, `lib/export/client-exporter.ts`, `lib/export/gif-encoder.ts`):** Client-side MP4 (`1080p`, `4K`, `8K` upscale) with Broadcast Audio mastering + zero-dependency GIF89a loop export + optional cloud worker endpoint (`/api/export`).

### E. Dashboard, Audio Lab & Public Share Page
- **Dashboard (`app/dashboard/page.tsx`):** Live video snapshots (`#t=1.0`) with hover preview, custom Folders (`General`, `IG Audits`, `Real Estate`, `Creators`, `Internal`, `+ New Folder`), Client Tags, Search, and complete server-side deletion.
- **Audio Lab (`app/enhance/page.tsx`):** Live Dry/Wet A/B Web Audio mastering (`Broadcast Clean`, `Deep Podcast Voice`, `Crisp Studio Air`) that updates DSP nodes in real time and persists the profile to the video.
- **Public Share Page (`app/v/[id]/page.tsx`):** Renders full Remotion composition, clickable chapters, configurable CTA (default Calendly), emoji reactions, and view counter.

---

## 3. Supabase & Vercel State
- **Supabase Migrations Applied:**
  1. `shinobi_studio_v2_columns` — added `webcam_url`, `markers`, `cta_label`, `cta_url`, `edit_props`, `folder`, `tags` to `public.videos`; `props` to `public.video_edits`; created `public.brand_presets`.
  2. `enable_rls_videos_and_brand_presets` + `lockdown_public_select_rls` — RLS enabled on all tables with **`USING (false)`** for `anon` (zero anonymous table listing). All DB access runs server-side via `lib/server/supabase-admin.ts` (`SECRET_KEYS_SUPABASE`); `/v/[id]` reads a single video by UUID via `GET /api/videos/[id]`.
- **Local Disk Fallback Guard:** `/api/local-upload` and `/api/save-video` disk fallback is strictly **development-only**; on Vercel (`process.env.VERCEL`) it returns `503` with a clear prompt to save the browser's `.webm` backup rather than writing to Vercel's ephemeral filesystem.
- **Server-Side Admin Helper (`lib/server/supabase-admin.ts`):** Uses `SECRET_KEYS_SUPABASE` for all server writes and `DELETE /api/videos/[id]` (which deletes `.webm`, `webcam`, `thumbnail`, `.vtt`, `bgMusic` from Supabase Storage bucket `videos`, dependent DB rows, and any local `public/uploads/` files).
- **Vercel Env Vars Configured (`production`):** `ADMIN_PASSWORD`, `RESEND_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SECRET_KEYS_SUPABASE` (`sensitive`, also on `preview`).
- **Optional Env Vars (Not yet set — add when desired):**
  - `OPENAI_API_KEY` → activates automatic Whisper word-level transcription in `/api/transcribe` (currently uses local script pacing fallback).
  - `ELEVENLABS_API_KEY` → activates cloud AI voice isolation in `/api/enhance-audio` (currently uses built-in Broadcast Mastering).
  - `EXPORT_WORKER_URL` → optional cloud FFmpeg/Remotion Lambda worker for `/api/export`.

---

## 4. Suggested Next Steps (Backlog for Future Sessions)
1. **Rich Link Previews (OpenGraph) on `/v/[id]`:** Add server-side `generateMetadata` using `thumbnail_url` & `title` so WhatsApp/Slack/LinkedIn/iMessage show a branded video card.
2. **Email Embed ("Copy for Gmail") & Resend Watch Alerts:** Wire `RESEND_API_KEY` + `/api/notify` to email when a prospect watches a shared video + % watched.
3. **Groq or OpenAI Whisper Transcription + AI Summary/Auto-Chapters:** Connect `OPENAI_API_KEY` or `GROQ_API_KEY` in `/api/transcribe` to auto-generate captions, chapters, and follow-up email drafts.
4. **Integrate with `shinobirise-system` (if desired):** Keep `shinobi-studio` standalone at `studio.shinobirise.com` and link/embed from `shinobirise-system`, or share auth/brand presets via Supabase.
