-- Phase 4.2: Identity, Roles, Profile Initialization, Audit Trail, and Baseline RLS
-- Follows approved SRS v1.0 initial roles: 'learner' and 'administrator'.
-- Future roles (e.g. 'editor', 'reviewer') can be added via controlled migrations.

-- 1. Restricted private schema for security-sensitive functions and triggers
CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Application tables
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 120),
  timezone TEXT NOT NULL DEFAULT 'UTC' CHECK (char_length(btrim(timezone)) BETWEEN 1 AND 100),
  avatar_path TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.roles (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  key TEXT NOT NULL UNIQUE CHECK (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  assigned_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT user_roles_user_role_unique UNIQUE (user_id, role_id)
);

CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);
CREATE INDEX user_roles_role_id_idx ON public.user_roles (role_id);

CREATE TABLE public.audit_events (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  actor_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (char_length(btrim(action)) BETWEEN 1 AND 100),
  entity_type TEXT NOT NULL CHECK (char_length(btrim(entity_type)) BETWEEN 1 AND 64),
  entity_id UUID NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX audit_events_created_at_idx ON public.audit_events (created_at DESC);
CREATE INDEX audit_events_actor_id_idx ON public.audit_events (actor_id);
CREATE INDEX audit_events_entity_idx ON public.audit_events (entity_type, entity_id);

-- 3. Seed approved SRS v1.0 initial roles only
INSERT INTO public.roles (key, name, description)
VALUES
  ('learner', 'Learner', 'Standard authenticated learner with access to personal study records.'),
  ('administrator', 'Administrator', 'Privileged platform administrator for governance and security oversight.')
ON CONFLICT (key) DO NOTHING;

-- 4. Private helper & trigger functions (pinned empty search_path, schema-qualified)
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE FUNCTION private.current_user_has_role(target_role_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      INNER JOIN public.roles AS r ON r.id = ur.role_id
      WHERE ur.user_id = auth.uid()
        AND r.key = target_role_key
    );
$$;

REVOKE ALL ON FUNCTION private.current_user_has_role(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_has_role(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name TEXT;
  v_learner_role_id UUID;
BEGIN
  v_display_name := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'display_name'), '');
  IF v_display_name IS NULL THEN
    v_display_name := NULLIF(pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1), '');
  END IF;
  IF v_display_name IS NULL THEN
    v_display_name := 'Learner';
  END IF;
  v_display_name := pg_catalog.left(v_display_name, 120);

  INSERT INTO public.profiles (id, display_name, timezone)
  VALUES (NEW.id, v_display_name, 'UTC')
  ON CONFLICT (id) DO NOTHING;

  SELECT r.id
    INTO v_learner_role_id
    FROM public.roles AS r
   WHERE r.key = 'learner';

  IF v_learner_role_id IS NULL THEN
    RAISE EXCEPTION 'Required default role "learner" is missing from public.roles';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, assigned_by)
  VALUES (NEW.id, v_learner_role_id, NULL)
  ON CONFLICT (user_id, role_id) DO NOTHING;

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    NEW.id,
    'profile.initialized',
    'profile',
    NEW.id,
    pg_catalog.jsonb_build_object('source', 'auth.users_insert')
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

CREATE OR REPLACE FUNCTION private.audit_user_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role_key TEXT;
  v_actor UUID;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT r.key INTO v_role_key FROM public.roles AS r WHERE r.id = NEW.role_id;
    v_actor := COALESCE(NEW.assigned_by, auth.uid());
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_actor,
      'user_role.assigned',
      'user_role',
      NEW.user_id,
      pg_catalog.jsonb_build_object('role_key', v_role_key, 'target_user_id', NEW.user_id)
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT r.key INTO v_role_key FROM public.roles AS r WHERE r.id = OLD.role_id;
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      auth.uid(),
      'user_role.revoked',
      'user_role',
      OLD.user_id,
      pg_catalog.jsonb_build_object('role_key', v_role_key, 'target_user_id', OLD.user_id)
    );
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.audit_user_role_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_user_role_changed
  AFTER INSERT OR DELETE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_user_role_change();

-- 5. Least-privilege table grants & Row-Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (display_name, timezone, avatar_path) ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

REVOKE ALL ON TABLE public.roles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.roles TO authenticated;
GRANT ALL ON TABLE public.roles TO service_role;

CREATE POLICY roles_select_authenticated
  ON public.roles
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_roles TO authenticated;
GRANT ALL ON TABLE public.user_roles TO service_role;

CREATE POLICY user_roles_select_own
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY user_roles_select_admin
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

REVOKE ALL ON TABLE public.audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.audit_events TO authenticated;
GRANT SELECT, INSERT ON TABLE public.audit_events TO service_role;

CREATE POLICY audit_events_select_admin
  ON public.audit_events
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));
