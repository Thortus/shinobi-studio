-- Additive, zero-breakage migration for ShinobiRise Studio v2
-- Safe to run multiple times (idempotent)

ALTER TABLE IF EXISTS public.videos
  ADD COLUMN IF NOT EXISTS webcam_url text,
  ADD COLUMN IF NOT EXISTS markers jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cta_label text,
  ADD COLUMN IF NOT EXISTS cta_url text,
  ADD COLUMN IF NOT EXISTS edit_props jsonb,
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS folder text DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}'::text[];

CREATE TABLE IF NOT EXISTS public.brand_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  config jsonb NOT NULL,
  created_at timestamptz DEFAULT now()
);
