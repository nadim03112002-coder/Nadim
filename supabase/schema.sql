-- =============================================================================
-- SCHOOL+ Multi-Tenant School ERP & Smart Learning — Hardened Supabase Schema
-- Run this entire script ONCE inside Supabase Dashboard -> SQL Editor -> Run
-- Enforces strict Tenant Isolation, Server-Secrets vaulting, and RLS
-- =============================================================================

-- 1. Schools registry
CREATE TABLE IF NOT EXISTS public.schools (
  id TEXT PRIMARY KEY,
  code TEXT DEFAULT '',
  name TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_schools_code ON public.schools (code);

-- 2. Users (Admins, Principals, Teachers, Accountants, Parents, Students, Drivers)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT DEFAULT '',
  mobile TEXT DEFAULT '',
  school_id TEXT DEFAULT '',
  role TEXT DEFAULT 'STUDENT',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_school ON public.users (school_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_mobile ON public.users (mobile);

-- 3. Firebase Cloud Messaging (FCM) Device Tokens
CREATE TABLE IF NOT EXISTS public.fcm_tokens (
  token_key TEXT PRIMARY KEY,
  user_id TEXT DEFAULT '',
  student_id TEXT DEFAULT '',
  school_id TEXT DEFAULT '',
  class_id TEXT DEFAULT '',
  class_name TEXT DEFAULT '',
  role TEXT DEFAULT '',
  platform TEXT DEFAULT 'pwa',
  token TEXT NOT NULL,
  device_id TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_school ON public.fcm_tokens (school_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user ON public.fcm_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_student ON public.fcm_tokens (student_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_platform ON public.fcm_tokens (platform);

-- 4. Web Push Subscriptions & Monthly Fee Dues Snapshot
CREATE TABLE IF NOT EXISTS public.webpush_subs (
  id TEXT PRIMARY KEY,
  user_id TEXT DEFAULT '',
  school_id TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webpush_subs_school ON public.webpush_subs (school_id);

CREATE TABLE IF NOT EXISTS public.webpush_dues (
  due_key TEXT PRIMARY KEY,
  student_id TEXT DEFAULT '',
  school_id TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webpush_dues_school ON public.webpush_dues (school_id);

-- 5. Unified Multi-Tenant Document & Realtime Store
CREATE TABLE IF NOT EXISTS public.kv_documents (
  path TEXT PRIMARY KEY,
  collection_path TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  school_id TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kv_collection ON public.kv_documents (collection_path);
CREATE INDEX IF NOT EXISTS idx_kv_school_collection ON public.kv_documents (school_id, collection_path);
CREATE INDEX IF NOT EXISTS idx_kv_updated_at ON public.kv_documents (updated_at DESC);

-- 6. Server-Only Secrets Vault (Zero client/anon/authenticated access; service_role ONLY)
CREATE TABLE IF NOT EXISTS public.server_secrets (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Enable Realtime on Core Tables (Idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'kv_documents'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kv_documents;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'schools'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.schools;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'users'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
  END IF;
END $$;

-- 8. Row-Level Security (RLS) Helpers & Policies
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fcm_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webpush_subs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webpush_dues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kv_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_secrets ENABLE ROW LEVEL SECURITY;

-- JWT / Tenant Helper Functions
CREATE OR REPLACE FUNCTION public.app_jwt_claims()
RETURNS JSONB
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;

CREATE OR REPLACE FUNCTION public.app_jwt_uid()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(public.app_jwt_claims()->>'sub', '');
$$;

CREATE OR REPLACE FUNCTION public.app_jwt_email()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT LOWER(COALESCE(public.app_jwt_claims()->>'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.app_jwt_email_verified()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE((public.app_jwt_claims()->>'email_verified')::boolean, false);
$$;

CREATE OR REPLACE FUNCTION public.app_is_superadmin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT public.app_jwt_email_verified() AND public.app_jwt_email() = 'nadimanwar794@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.app_jwt_school_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(public.app_jwt_claims()->>'schoolId', '');
$$;

CREATE OR REPLACE FUNCTION public.app_user_school_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT NULLIF(school_id, '') FROM public.users WHERE id = public.app_jwt_uid() LIMIT 1),
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.app_can_access_school(target_school_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT public.app_is_superadmin()
    OR (
      COALESCE(target_school_id, '') <> '' AND (
        target_school_id = public.app_jwt_school_id()
        OR target_school_id = public.app_user_school_id()
      )
    );
$$;

-- Purge insecure legacy permissive policies
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['schools', 'users', 'fcm_tokens', 'webpush_subs', 'webpush_dues', 'kv_documents', 'server_secrets']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS life_maker_rw_policy ON public.%I;', tbl);
  END LOOP;
END $$;

-- server_secrets: NO policies created for anon/authenticated (service_role bypasses RLS exclusively)
REVOKE ALL ON public.server_secrets FROM anon, authenticated;

-- schools: Public read for school websites; writes restricted to SuperAdmin or assigned school admin
DROP POLICY IF EXISTS schools_select_public ON public.schools;
CREATE POLICY schools_select_public ON public.schools
  FOR SELECT USING (true);

DROP POLICY IF EXISTS schools_insert_superadmin ON public.schools;
CREATE POLICY schools_insert_superadmin ON public.schools
  FOR INSERT WITH CHECK (public.app_is_superadmin());

DROP POLICY IF EXISTS schools_update_tenant ON public.schools;
CREATE POLICY schools_update_tenant ON public.schools
  FOR UPDATE USING (public.app_can_access_school(id))
  WITH CHECK (public.app_can_access_school(id));

DROP POLICY IF EXISTS schools_delete_superadmin ON public.schools;
CREATE POLICY schools_delete_superadmin ON public.schools
  FOR DELETE USING (public.app_is_superadmin());

-- users: Strict self-or-SuperAdmin access; block self role/privilege escalation
DROP POLICY IF EXISTS users_select_scoped ON public.users;
CREATE POLICY users_select_scoped ON public.users
  FOR SELECT USING (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND id = public.app_jwt_uid())
    OR public.app_can_access_school(school_id)
  );

DROP POLICY IF EXISTS users_insert_scoped ON public.users;
CREATE POLICY users_insert_scoped ON public.users
  FOR INSERT WITH CHECK (
    public.app_is_superadmin()
    OR (
      public.app_jwt_uid() <> ''
      AND id = public.app_jwt_uid()
      AND UPPER(COALESCE(role, 'STUDENT')) NOT IN ('SUPERADMIN', 'ADMIN', 'SUPER_ADMIN', 'SCHOOL_ADMIN', 'SCHOOLADMIN', 'PRINCIPAL', 'SCHOOL_SUB_ADMIN')
    )
  );

DROP POLICY IF EXISTS users_update_scoped ON public.users;
CREATE POLICY users_update_scoped ON public.users
  FOR UPDATE USING (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND id = public.app_jwt_uid())
  )
  WITH CHECK (
    public.app_is_superadmin()
    OR (
      public.app_jwt_uid() <> ''
      AND id = public.app_jwt_uid()
      AND UPPER(COALESCE(role, 'STUDENT')) NOT IN ('SUPERADMIN', 'ADMIN', 'SUPER_ADMIN', 'SCHOOL_ADMIN', 'SCHOOLADMIN', 'PRINCIPAL', 'SCHOOL_SUB_ADMIN')
    )
  );

DROP POLICY IF EXISTS users_delete_superadmin ON public.users;
CREATE POLICY users_delete_superadmin ON public.users
  FOR DELETE USING (public.app_is_superadmin());

-- fcm_tokens: Owner / Tenant scoped
DROP POLICY IF EXISTS fcm_tokens_scoped ON public.fcm_tokens;
CREATE POLICY fcm_tokens_scoped ON public.fcm_tokens
  FOR ALL USING (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND user_id = public.app_jwt_uid())
    OR public.app_can_access_school(school_id)
  )
  WITH CHECK (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND user_id = public.app_jwt_uid())
    OR public.app_can_access_school(school_id)
  );

-- webpush_subs: Owner / SuperAdmin scoped
DROP POLICY IF EXISTS webpush_subs_scoped ON public.webpush_subs;
CREATE POLICY webpush_subs_scoped ON public.webpush_subs
  FOR ALL USING (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND user_id = public.app_jwt_uid())
    OR public.app_can_access_school(school_id)
  )
  WITH CHECK (
    public.app_is_superadmin()
    OR (public.app_jwt_uid() <> '' AND user_id = public.app_jwt_uid())
    OR public.app_can_access_school(school_id)
  );

-- webpush_dues: Tenant / SuperAdmin scoped
DROP POLICY IF EXISTS webpush_dues_scoped ON public.webpush_dues;
CREATE POLICY webpush_dues_scoped ON public.webpush_dues
  FOR ALL USING (public.app_can_access_school(school_id))
  WITH CHECK (public.app_can_access_school(school_id));

-- kv_documents: Block sensitive backend secret prefixes, allow public school/lesson metadata, student chat, and isolate ERP tenant data
DROP POLICY IF EXISTS kv_documents_select_scoped ON public.kv_documents;
CREATE POLICY kv_documents_select_scoped ON public.kv_documents
  FOR SELECT USING (
    collection_path NOT IN ('system_config', 'school_payment_configs', 'school_payment_orders', 'system_email_otps', 'system_otp_cooldowns', 'qr_login_nonces')
    AND (
      public.app_is_superadmin()
      OR collection_path IN ('system_settings', 'settings', 'config', 'schools', 'content_data', 'lesson_meta')
      OR collection_path LIKE 'lesson\_%' ESCAPE '\'
      OR collection_path LIKE 'content\_index%' ESCAPE '\'
      OR collection_path LIKE 'chat/%'
      OR collection_path ~ '^users/[^/]+/(test_results|history)$'
      OR (collection_path ~ '^users/[^/]+$' AND doc_id IN ('lastMcqPerformance', 'lastHistoryItem'))
      OR collection_path ~ '^schools/[^/]+/(classes|sessions|notices|holidays|events|class_seat_configs|bus_routes)$'
      OR (public.app_jwt_uid() <> '' AND collection_path IN ('users', 'school_users', 'school_user_links') AND doc_id = public.app_jwt_uid())
      OR public.app_can_access_school(school_id)
    )
  );

DROP POLICY IF EXISTS kv_documents_insert_scoped ON public.kv_documents;
CREATE POLICY kv_documents_insert_scoped ON public.kv_documents
  FOR INSERT WITH CHECK (
    collection_path NOT IN ('system_config', 'school_payment_configs', 'school_payment_orders', 'system_email_otps', 'system_otp_cooldowns', 'qr_login_nonces')
    AND (
      public.app_is_superadmin()
      OR collection_path LIKE 'lesson\_%' ESCAPE '\'
      OR collection_path IN ('content_data', 'lesson_meta')
      OR collection_path LIKE 'content\_index%' ESCAPE '\'
      OR collection_path LIKE 'chat/%'
      OR collection_path ~ '^users/[^/]+/(test_results|history)$'
      OR (collection_path ~ '^users/[^/]+$' AND doc_id IN ('lastMcqPerformance', 'lastHistoryItem'))
      OR collection_path ~ '^schools/[^/]+/(admissions|inquiries|public_test_attempts)$'
      OR (public.app_jwt_uid() <> '' AND collection_path IN ('users', 'school_user_links') AND doc_id = public.app_jwt_uid())
      OR public.app_can_access_school(school_id)
    )
  );

DROP POLICY IF EXISTS kv_documents_update_scoped ON public.kv_documents;
CREATE POLICY kv_documents_update_scoped ON public.kv_documents
  FOR UPDATE USING (
    collection_path NOT IN ('system_config', 'school_payment_configs', 'school_payment_orders', 'system_email_otps', 'system_otp_cooldowns', 'qr_login_nonces')
    AND (
      public.app_is_superadmin()
      OR collection_path LIKE 'lesson\_%' ESCAPE '\'
      OR collection_path IN ('content_data', 'lesson_meta')
      OR collection_path LIKE 'content\_index%' ESCAPE '\'
      OR collection_path LIKE 'chat/%'
      OR collection_path ~ '^users/[^/]+/(test_results|history)$'
      OR (collection_path ~ '^users/[^/]+$' AND doc_id IN ('lastMcqPerformance', 'lastHistoryItem'))
      OR (public.app_jwt_uid() <> '' AND collection_path IN ('users', 'school_user_links') AND doc_id = public.app_jwt_uid())
      OR public.app_can_access_school(school_id)
    )
  )
  WITH CHECK (
    collection_path NOT IN ('system_config', 'school_payment_configs', 'school_payment_orders', 'system_email_otps', 'system_otp_cooldowns', 'qr_login_nonces')
    AND (
      public.app_is_superadmin()
      OR collection_path LIKE 'lesson\_%' ESCAPE '\'
      OR collection_path IN ('content_data', 'lesson_meta')
      OR collection_path LIKE 'content\_index%' ESCAPE '\'
      OR collection_path LIKE 'chat/%'
      OR collection_path ~ '^users/[^/]+/(test_results|history)$'
      OR (collection_path ~ '^users/[^/]+$' AND doc_id IN ('lastMcqPerformance', 'lastHistoryItem'))
      OR (public.app_jwt_uid() <> '' AND collection_path IN ('users', 'school_user_links') AND doc_id = public.app_jwt_uid())
      OR public.app_can_access_school(school_id)
    )
  );

DROP POLICY IF EXISTS kv_documents_delete_scoped ON public.kv_documents;
CREATE POLICY kv_documents_delete_scoped ON public.kv_documents
  FOR DELETE USING (
    public.app_is_superadmin()
    OR (
      collection_path NOT IN ('system_config', 'school_payment_configs', 'school_payment_orders', 'system_email_otps', 'system_otp_cooldowns', 'qr_login_nonces')
      AND (
        collection_path LIKE 'lesson\_%/_history' ESCAPE '\'
        OR collection_path LIKE 'chat/%'
        OR public.app_can_access_school(school_id)
      )
    )
  );
