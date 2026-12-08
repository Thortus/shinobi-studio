# ShinobiRise Studio — Architecture & Product Decisions Log

> Persistent log of decisions that matter and the reasoning behind them. Updated at the end of each working session.

---

## Session 2026-12-01 — ShinobiRise Studio v2 (Recordly + OBS + Loom Overhaul & Production Deploy)

### 1. Reimplement Recordly-style features from scratch instead of copying Recordly code
- **Decision:** Build frame styling, zooms/ultra-zooms, click effects, webcam bubble, speed ramps, and export natively on `shinobi-studio` (Next.js 16 + Remotion 4) rather than importing or copying code from `webadderallorg/Recordly` or using `morluto/rea`.
- **Reasoning:** Recordly is licensed under **GNU AGPL-3.0**, which would legally require open-sourcing the entire `shinobi-studio` SaaS if copied. Additionally, Recordly is an Electron + native ScreenCaptureKit desktop app, whereas `shinobi-studio` is a web app deployed on Vercel.

### 2. Zero external native/WASM build dependencies for Export & Segmentation
- **Decision:** Implement client-side MP4 (1080p / 4K / 8K upscale) via native browser `MediaRecorder` + Canvas2D + Web Audio mastering, pure TypeScript GIF89a LZW encoding (`lib/export/gif-encoder.ts`), and lazy runtime CDN loading for MediaPipe Selfie Segmentation with offline Canvas/Chroma fallback (`lib/video/webcam-segmentation.ts`).
- **Reasoning:** Keeps Vercel serverless builds fast and lightweight (no `ffmpeg.wasm` bloat or native binary failures), guarantees instant offline/browser export out of the box, and leaves `/api/export` ready to offload to a cloud worker when configured.

### 3. Unified Obsidian Studio Design System with Light/Dark Toggle
- **Decision:** Replace the 3 conflicting visual themes (dark landing, lavender dashboard/recorder, charcoal/indigo editor) with a single ShinobiRise identity (`#0B090C` Obsidian / `#A52A3A` Crimson + `Geist` font) and a persistent `StudioShell` with a Light/Dark toggle (`html[data-theme="light"]` using attribute selectors safe against Tailwind v4/LightningCSS).
- **Reasoning:** Creates a cohesive, agency-grade brand experience across every route while preserving high-contrast legibility in both Dark and Light modes.

### 4. Local-First Hybrid Storage Fallback alongside Supabase
- **Decision:** Route uploads and CRUD through unified endpoints (`/api/local-upload`, `/api/save-video`, `/api/videos`, `/api/videos/[id]`) that use Supabase when reachable and seamlessly fall back to `public/uploads/` + `.local-studio-db.json` (gitignored) when Supabase has an outage or is paused.
- **Reasoning:** During testing, Supabase experienced a partial outage (`52.2%` success rate, `fetch failed`). The hybrid layer ensures local recording, editing, and playback never block the creator.

### 5. Security Hardening: Server-Side Admin Key + Supabase RLS + Complete Storage Cleanup
- **Decision:**
  - Enable **Row Level Security (RLS)** on `public.videos` and `public.brand_presets` (public `SELECT` only for `/v/[id]` share links).
  - Route all server writes and `DELETE` storage cleanup (`.webm`, `webcam`, `thumbnail`, `.vtt`, `bgMusic`) through `lib/server/supabase-admin.ts` using `SECRET_KEYS_SUPABASE` (configured as `sensitive` in Vercel).
  - Migrate `middleware.ts` → `proxy.ts` and disable Next.js dev indicator (`devIndicators: false`).
- **Reasoning:** Eliminates the critical open-table RLS vulnerability, prevents orphaned files from accumulating in Supabase Storage when deleting recordings, and removes Next.js 16 deprecation warnings.

### 6. Automatic Click Zoom (2.0x) & 3s-Hold Ultra Zoom (4.5x) via Chrome Extension v2
- **Decision:** Build an MV3 Chrome Extension (`chrome-extension/`) that measures `mousedown` → `mouseup` hold duration across all browser tabs (including PDFs opened in Chrome) and syncs automatically with `Recorder.tsx` via `window.postMessage` (`studio-bridge.js`).
- **Reasoning:** Browsers block reading cursor coordinates outside the active tab for security. A lightweight Chrome Extension bridges that gap automatically with zero manual JSON import, enabling single-click smooth zoom and 2–3s hold Ultra Zoom on websites and PDFs.

### 7. Always-On-Top Floating Teleprompter via Document Picture-in-Picture
- **Decision:** Add `lib/video/pip-teleprompter.ts` using Chrome's `documentPictureInPicture.requestWindow()` with live Speed (`0.2x–3.0x`), Font Size, Pause/Play, and Restart controls.
- **Reasoning:** An OS-level PiP window stays visible on top of Instagram, PDFs, Word, or any macOS app right below the webcam lens, and is never captured when sharing a Tab or App Window.

### 8. Audio Stability & True A/B Mastering
- **Decision:**
  - Remove dynamic CSS `filter: blur(...)` from the `<Video>` wrapper during zoom transitions (replaced with pure GPU `scale3d` / `translate3d`) and throttle `frameupdate` sync to ~12Hz.
  - Soften the live mic Noise Gate to `-62 dB` with a `380ms` hold time and `0.25` floor.
  - Rebuild Audio Lab (`app/enhance/page.tsx`) with a true Dry/Wet parallel Web Audio graph and live DSP node parameter updates.
- **Reasoning:** Eliminates audio stutter during zoom animations, stops the noise gate from chopping quiet speech, and makes tone switching and A/B bypass audible in real time without silencing playback.

### 9. Ergonomic Recording Controls & Live Framing
- **Decision:**
  - Use single-key toggles during recording (`C` Cam Fullscreen ↔ Bubble, `S` Screen Only, `B` Split 50/50, `Space` Pause/Resume, `Double-Space` Stop & Save) and default `Multi-Track Webcam` to `false` so live scene switches are recorded directly.
  - Fix 16:9 webcam squashing using true `object-fit: cover` crop + `Face Zoom` (`1.25x`), freely draggable camera bubble on preview, and interactive **Pan / Reframe (`Drag Screen on Preview`)** + **Crop-to-Fill** in the Studio Editor.
### 10. Strict Zero-Anon RLS & Production-Only Ephemeral Disk Guard
- **Decision:**
  - Lock down `public.videos` and `public.brand_presets` RLS policies to `USING (false)` (migration `lockdown_public_select_rls`) so anonymous clients with `NEXT_PUBLIC_SUPABASE_ANON_KEY` cannot list rows, client tags, or folders. All reads/writes go exclusively through server API routes using `SECRET_KEYS_SUPABASE` (including `/api/notify`).
  - Reject local disk fallback (`/api/local-upload` and `/api/save-video`) with `503` whenever `process.env.VERCEL` is set, prompting the user to download their local `.webm` safety backup instead of silently writing to Vercel's ephemeral filesystem.
- **Reasoning:** Prevents data exposure via the public anon key and eliminates silent recording loss if Supabase has an outage in production.

---

## Session 2026-12-08 — Production Smoke-Test Fixes (UX, Mobile, Accessibility & Modals)

### 11. User-Facing Copy, Non-Trapping Export Modal, Mobile-First Preview & Reliable Scrubbing
- **Decision:**
  - Replace `.env.local` developer setup messages in `/api/transcribe` and `/api/enhance-audio` with clean user-facing copy + floating editor toasts (while keeping Whisper & ElevenLabs API integrations intact).
  - Add `Escape` dismiss, backdrop dismiss, labeled `Close / Done` button, `aria-label` on close icon, and `beforeunload` warning while exporting in `ExportModal.tsx`, and prevent stacking with the Shortcuts modal.
  - Fix mobile horizontal overflow (`overflow-x-hidden`, compact `Export` label), put Video Preview + Timeline **above** Inspector controls on mobile (`flex-col-reverse lg:flex-row`), and add a responsive hamburger nav menu in `StudioShell.tsx`.
  - Add loading skeletons on Dashboard stats (no `0 VIDEOS` flash), create folders in place with a toast + `"Open folder"` action instead of auto-switching to an empty view, and show a toast on Share copy.
  - Fix timeline click-to-scrub inside clips (`!dragInfo.moved` seeks on `mouseup` + `onClick`), disable `Split Clip` at frame 0 / outside splittable clips, and add `aria-label` across all icon-only controls.
- **Reasoning:** Resolves every P0–P3 issue caught in the live desktop + 390px mobile smoke test on `https://studio.shinobirise.com`. Note on Remotion licensing: single-user/solo founder usage is covered under Remotion's free license (≤ 3 people).


