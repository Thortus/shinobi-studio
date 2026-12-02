-- Reproducible RLS lockdown migration for ShinobiRise Studio v2
-- Matches live Supabase migrations: enable_rls_videos_and_brand_presets + lockdown_public_select_rls
-- All reads/writes go exclusively through server API routes using SECRET_KEYS_SUPABASE.

ALTER TABLE IF EXISTS public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.brand_presets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'videos' AND policyname = 'Public read videos for share links'
  ) THEN
    CREATE POLICY "Public read videos for share links"
      ON public.videos
      FOR SELECT
      TO anon, authenticated
      USING (false);
  ELSE
    ALTER POLICY "Public read videos for share links"
      ON public.videos
      USING (false);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'brand_presets' AND policyname = 'Public read brand presets'
  ) THEN
    CREATE POLICY "Public read brand presets"
      ON public.brand_presets
      FOR SELECT
      TO anon, authenticated
      USING (false);
  ELSE
    ALTER POLICY "Public read brand presets"
      ON public.brand_presets
      USING (false);
  END IF;
END $$;
