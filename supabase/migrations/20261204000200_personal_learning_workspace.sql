-- Phase 4.6: Personal Learning Workspace
-- Implements user-private learning plans, ordered plan concept targets with prerequisite visibility,
-- study sessions with overlap & duration integrity, optional single active timer, weekly/monthly goals,
-- concept estimates, canonical user progress, private Markdown notes, bookmarks,
-- timezone-aware DST-safe calendar aggregations, and strict owner-only Row-Level Security.

-- 1. Profile timezone validation guard (rejects invalid IANA timezone identifiers cleanly)
CREATE OR REPLACE FUNCTION private.validate_profile_timezone()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tz TEXT;
BEGIN
  v_tz := pg_catalog.btrim(COALESCE(NEW.timezone, ''));
  IF v_tz = '' THEN
    RAISE EXCEPTION 'Timezone cannot be empty.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_timezone_names AS ptz
    WHERE ptz.name = v_tz
  ) THEN
    RAISE EXCEPTION 'Invalid IANA timezone "%".', v_tz
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.timezone := v_tz;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_profile_timezone() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_validate_timezone
  BEFORE INSERT OR UPDATE OF timezone ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_profile_timezone();

-- Helper returning caller's validated IANA timezone (defaults safely to UTC)
CREATE OR REPLACE FUNCTION private.get_caller_timezone()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_tz TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN 'UTC';
  END IF;

  SELECT p.timezone INTO v_tz
  FROM public.profiles AS p
  WHERE p.id = v_uid;

  IF v_tz IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_timezone_names AS ptz WHERE ptz.name = v_tz
  ) THEN
    RETURN 'UTC';
  END IF;

  RETURN v_tz;
END;
$$;

REVOKE ALL ON FUNCTION private.get_caller_timezone() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.get_caller_timezone() TO authenticated, service_role;

-- 2. Personal learning tables
CREATE TABLE public.learning_plans (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  start_date DATE NULL,
  target_date DATE NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (
    status IN ('planned', 'active', 'paused', 'completed', 'archived')
  ),
  planned_minutes INTEGER NULL CHECK (
    planned_minutes IS NULL OR (planned_minutes >= 0 AND planned_minutes <= 1000000)
  ),
  completed_at TIMESTAMPTZ NULL,
  archived_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT learning_plans_valid_dates CHECK (
    target_date IS NULL OR start_date IS NULL OR target_date >= start_date
  )
);

CREATE INDEX learning_plans_user_status_idx
  ON public.learning_plans (user_id, status, updated_at DESC);

CREATE TABLE public.learning_targets (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.learning_plans(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 0),
  estimated_minutes INTEGER NULL CHECK (
    estimated_minutes IS NULL OR (estimated_minutes >= 0 AND estimated_minutes <= 100000)
  ),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  target_date DATE NULL,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    status IN ('not_started', 'in_progress', 'completed', 'paused', 'blocked')
  ),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT learning_targets_plan_concept_unique UNIQUE (plan_id, concept_id)
);

CREATE INDEX learning_targets_plan_order_idx
  ON public.learning_targets (plan_id, display_order, created_at);
CREATE INDEX learning_targets_user_concept_idx
  ON public.learning_targets (user_id, concept_id);
CREATE INDEX learning_targets_user_status_idx
  ON public.learning_targets (user_id, status);

CREATE TABLE public.user_progress (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    status IN ('not_started', 'in_progress', 'completed', 'paused')
  ),
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (user_id, concept_id)
);

CREATE INDEX user_progress_user_status_idx ON public.user_progress (user_id, status);

CREATE TABLE public.learning_estimates (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes >= 0 AND estimated_minutes <= 100000),
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'historical')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT learning_estimates_user_concept_unique UNIQUE (user_id, concept_id)
);

CREATE INDEX learning_estimates_user_concept_idx ON public.learning_estimates (user_id, concept_id);

CREATE TABLE public.study_sessions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id UUID NULL REFERENCES public.learning_plans(id) ON DELETE SET NULL,
  target_id UUID NULL REFERENCES public.learning_targets(id) ON DELETE SET NULL,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  session_date DATE NOT NULL,
  started_at TIMESTAMPTZ NULL,
  ended_at TIMESTAMPTZ NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 1 AND duration_minutes <= 720),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT study_sessions_timestamp_pair CHECK (
    (started_at IS NULL AND ended_at IS NULL)
    OR (started_at IS NOT NULL AND ended_at IS NOT NULL AND ended_at > started_at)
  )
);

CREATE INDEX study_sessions_user_date_idx ON public.study_sessions (user_id, session_date DESC);
CREATE INDEX study_sessions_user_plan_idx ON public.study_sessions (user_id, plan_id, session_date DESC);
CREATE INDEX study_sessions_user_target_idx ON public.study_sessions (user_id, target_id, session_date DESC);
CREATE INDEX study_sessions_user_concept_idx ON public.study_sessions (user_id, concept_id, session_date DESC);
CREATE INDEX study_sessions_user_started_idx ON public.study_sessions (user_id, started_at DESC)
  WHERE started_at IS NOT NULL;

CREATE TABLE public.active_study_timers (
  user_id UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE RESTRICT,
  plan_id UUID NULL REFERENCES public.learning_plans(id) ON DELETE SET NULL,
  target_id UUID NULL REFERENCES public.learning_targets(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.learning_goals (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly')),
  goal_type TEXT NOT NULL CHECK (
    goal_type IN ('study_time', 'concept_completion', 'study_days', 'plan_completion')
  ),
  target_value NUMERIC(8,2) NOT NULL CHECK (target_value > 0 AND target_value <= 10000),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT learning_goals_valid_range CHECK (end_date >= start_date)
);

CREATE INDEX learning_goals_user_period_idx
  ON public.learning_goals (user_id, period_type, is_active, start_date DESC);

CREATE TABLE public.user_notes (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  body_markdown TEXT NOT NULL DEFAULT '' CHECK (char_length(body_markdown) <= 50000),
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  domain_id UUID NULL REFERENCES public.domains(id) ON DELETE SET NULL,
  concept_id UUID NULL REFERENCES public.concepts(id) ON DELETE SET NULL,
  resource_id UUID NULL REFERENCES public.resources(id) ON DELETE SET NULL,
  plan_id UUID NULL REFERENCES public.learning_plans(id) ON DELETE SET NULL,
  target_id UUID NULL REFERENCES public.learning_targets(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT user_notes_single_entity CHECK (
    pg_catalog.num_nonnulls(domain_id, concept_id, resource_id, plan_id, target_id) <= 1
  )
);

CREATE INDEX user_notes_user_updated_idx ON public.user_notes (user_id, updated_at DESC);
CREATE INDEX user_notes_tags_gin_idx ON public.user_notes USING gin (tags);
CREATE INDEX user_notes_user_concept_idx ON public.user_notes (user_id, concept_id) WHERE concept_id IS NOT NULL;
CREATE INDEX user_notes_user_resource_idx ON public.user_notes (user_id, resource_id) WHERE resource_id IS NOT NULL;

CREATE TABLE public.bookmarks (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('domain', 'concept', 'resource')),
  entity_id UUID NOT NULL,
  category_label TEXT NOT NULL DEFAULT '' CHECK (char_length(btrim(category_label)) <= 64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT bookmarks_unique_user_entity UNIQUE (user_id, entity_type, entity_id)
);

CREATE INDEX bookmarks_user_type_created_idx
  ON public.bookmarks (user_id, entity_type, created_at DESC);

-- 3. Timestamp triggers on mutable learning tables
CREATE TRIGGER learning_plans_set_updated_at
  BEFORE UPDATE ON public.learning_plans
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER learning_targets_set_updated_at
  BEFORE UPDATE ON public.learning_targets
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER user_progress_set_updated_at
  BEFORE UPDATE ON public.user_progress
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER learning_estimates_set_updated_at
  BEFORE UPDATE ON public.learning_estimates
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER study_sessions_set_updated_at
  BEFORE UPDATE ON public.study_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER learning_goals_set_updated_at
  BEFORE UPDATE ON public.learning_goals
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER user_notes_set_updated_at
  BEFORE UPDATE ON public.user_notes
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

-- 4. Ownership, referential integrity, and business-rule triggers

-- 4a. Shared ownership guard for user-owned rows
CREATE OR REPLACE FUNCTION private.enforce_learning_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();

  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL THEN
      RAISE EXCEPTION 'Authenticated user ownership is required.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v_uid IS NOT NULL AND NEW.user_id <> v_uid THEN
      RAISE EXCEPTION 'Cannot create personal learning records for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Cannot reassign ownership of personal learning records.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v_uid IS NOT NULL AND OLD.user_id <> v_uid THEN
      RAISE EXCEPTION 'Cannot modify another user''s personal learning records.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_learning_ownership() FROM PUBLIC, anon, authenticated;

-- 4b. Learning plans lifecycle & ownership validation
CREATE OR REPLACE FUNCTION private.validate_learning_plan_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create a learning plan for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
      NEW.completed_at := pg_catalog.now();
    ELSIF NEW.status <> 'completed' THEN
      NEW.completed_at := NULL;
    END IF;
    IF NEW.status = 'archived' AND NEW.archived_at IS NULL THEN
      NEW.archived_at := pg_catalog.now();
    ELSIF NEW.status <> 'archived' THEN
      NEW.archived_at := NULL;
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s learning plan.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
      NEW.completed_at := COALESCE(NEW.completed_at, pg_catalog.now());
    ELSIF NEW.status <> 'completed' THEN
      NEW.completed_at := NULL;
    END IF;
    IF NEW.status = 'archived' AND OLD.status <> 'archived' THEN
      NEW.archived_at := COALESCE(NEW.archived_at, pg_catalog.now());
    ELSIF NEW.status <> 'archived' THEN
      NEW.archived_at := NULL;
    END IF;
  END IF;

  NEW.title := pg_catalog.btrim(NEW.title);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_learning_plan_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER learning_plans_validate_row
  BEFORE INSERT OR UPDATE ON public.learning_plans
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_learning_plan_row();

-- 4c. Learning targets validation & canonical concept progress sync
CREATE OR REPLACE FUNCTION private.validate_learning_target_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_plan_owner UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create a learning target for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    SELECT p.user_id INTO v_plan_owner
    FROM public.learning_plans AS p
    WHERE p.id = NEW.plan_id;

    IF v_plan_owner IS NULL OR v_plan_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Learning target must belong to a learning plan owned by the same user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.concepts AS c
      WHERE c.id = NEW.concept_id
        AND c.status = 'published'
        AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Learning targets can only attach published canonical concepts.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status IN ('in_progress', 'completed') AND NEW.started_at IS NULL THEN
      NEW.started_at := pg_catalog.now();
    END IF;
    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
      NEW.completed_at := pg_catalog.now();
    ELSIF NEW.status <> 'completed' THEN
      NEW.completed_at := NULL;
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer learning target ownership.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.plan_id <> OLD.plan_id OR NEW.concept_id <> OLD.concept_id THEN
      RAISE EXCEPTION 'Learning target plan and concept references cannot be changed after creation.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status IN ('in_progress', 'completed') AND NEW.started_at IS NULL THEN
      NEW.started_at := COALESCE(OLD.started_at, pg_catalog.now());
    END IF;
    IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
      NEW.completed_at := COALESCE(NEW.completed_at, pg_catalog.now());
    ELSIF NEW.status <> 'completed' THEN
      NEW.completed_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_learning_target_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER learning_targets_validate_row
  BEFORE INSERT OR UPDATE ON public.learning_targets
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_learning_target_row();

CREATE OR REPLACE FUNCTION private.sync_user_progress_from_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing public.user_progress;
  v_next_status TEXT;
BEGIN
  IF NEW.status = 'blocked' THEN
    v_next_status := 'paused';
  ELSE
    v_next_status := NEW.status;
  END IF;

  SELECT * INTO v_existing
  FROM public.user_progress AS up
  WHERE up.user_id = NEW.user_id
    AND up.concept_id = NEW.concept_id;

  IF NOT FOUND THEN
    IF v_next_status <> 'not_started' THEN
      INSERT INTO public.user_progress (user_id, concept_id, status, started_at, completed_at)
      VALUES (
        NEW.user_id,
        NEW.concept_id,
        v_next_status,
        CASE WHEN v_next_status IN ('in_progress', 'completed', 'paused') THEN COALESCE(NEW.started_at, pg_catalog.now()) ELSE NULL END,
        CASE WHEN v_next_status = 'completed' THEN COALESCE(NEW.completed_at, pg_catalog.now()) ELSE NULL END
      );
    END IF;
    RETURN NEW;
  END IF;

  -- Preserve already completed concept mastery unless explicitly resetting target from completed -> in_progress/not_started
  IF v_existing.status = 'completed'
     AND (TG_OP = 'INSERT' OR OLD.status <> 'completed')
     AND v_next_status IN ('paused', 'not_started') THEN
    RETURN NEW;
  END IF;

  UPDATE public.user_progress
  SET
    status = v_next_status,
    started_at = CASE
      WHEN v_next_status IN ('in_progress', 'completed') THEN COALESCE(v_existing.started_at, NEW.started_at, pg_catalog.now())
      ELSE v_existing.started_at
    END,
    completed_at = CASE
      WHEN v_next_status = 'completed' THEN COALESCE(NEW.completed_at, v_existing.completed_at, pg_catalog.now())
      ELSE NULL
    END
  WHERE user_id = NEW.user_id
    AND concept_id = NEW.concept_id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_user_progress_from_target() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER learning_targets_sync_progress
  AFTER INSERT OR UPDATE OF status ON public.learning_targets
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_user_progress_from_target();

-- 4d. User progress & learning estimates validation triggers
CREATE OR REPLACE FUNCTION private.validate_user_progress_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create concept progress for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = NEW.concept_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Progress records can only reference published concepts.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s progress.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.status IN ('in_progress', 'completed') AND NEW.started_at IS NULL THEN
    NEW.started_at := pg_catalog.now();
  END IF;
  IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := pg_catalog.now();
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_user_progress_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER user_progress_validate_row
  BEFORE INSERT OR UPDATE ON public.user_progress
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_user_progress_row();

CREATE OR REPLACE FUNCTION private.validate_learning_estimate_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create estimates for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = NEW.concept_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Estimates can only reference published concepts.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s estimate.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_learning_estimate_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER learning_estimates_validate_row
  BEFORE INSERT OR UPDATE ON public.learning_estimates
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_learning_estimate_row();

-- 4e. Study sessions validation (ownership, duration alignment, no cross-plan overlaps)
CREATE OR REPLACE FUNCTION private.validate_study_session_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_user_tz TEXT := 'UTC';
  v_plan_owner UUID;
  v_target_rec public.learning_targets;
  v_elapsed_mins INTEGER;
BEGIN
  v_uid := auth.uid();

  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot log study sessions for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = NEW.concept_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Study sessions can only reference published canonical concepts.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s study session.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.target_id IS NOT NULL THEN
    SELECT * INTO v_target_rec
    FROM public.learning_targets AS lt
    WHERE lt.id = NEW.target_id;

    IF NOT FOUND OR v_target_rec.user_id <> NEW.user_id THEN
      RAISE EXCEPTION 'Session target must belong to the same learner.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.plan_id IS NULL THEN
      NEW.plan_id := v_target_rec.plan_id;
    ELSIF NEW.plan_id <> v_target_rec.plan_id THEN
      RAISE EXCEPTION 'Session target does not belong to the selected learning plan.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.concept_id <> v_target_rec.concept_id THEN
      RAISE EXCEPTION 'Session concept must match the selected learning target concept.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.plan_id IS NOT NULL THEN
    SELECT p.user_id INTO v_plan_owner
    FROM public.learning_plans AS p
    WHERE p.id = NEW.plan_id;

    IF v_plan_owner IS NULL OR v_plan_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Session learning plan must belong to the same learner.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  SELECT COALESCE(p.timezone, 'UTC') INTO v_user_tz
  FROM public.profiles AS p
  WHERE p.id = NEW.user_id;

  IF NEW.started_at IS NOT NULL AND NEW.ended_at IS NOT NULL THEN
    v_elapsed_mins := pg_catalog.round(EXTRACT(EPOCH FROM (NEW.ended_at - NEW.started_at)) / 60.0)::INTEGER;
    IF v_elapsed_mins < 1 OR v_elapsed_mins > 720 THEN
      RAISE EXCEPTION 'Timed session span must be between 1 and 720 minutes.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF pg_catalog.abs(NEW.duration_minutes - v_elapsed_mins) > 1 THEN
      RAISE EXCEPTION 'Reported session duration (%m) must match elapsed start/end interval (%m).',
        NEW.duration_minutes, v_elapsed_mins
        USING ERRCODE = 'check_violation';
    END IF;

    -- Prevent double counting across overlapping timed study intervals
    IF EXISTS (
      SELECT 1
      FROM public.study_sessions AS ss
      WHERE ss.user_id = NEW.user_id
        AND ss.id <> NEW.id
        AND ss.started_at IS NOT NULL
        AND ss.ended_at IS NOT NULL
        AND NEW.started_at < ss.ended_at
        AND NEW.ended_at > ss.started_at
    ) THEN
      RAISE EXCEPTION 'Overlapping timed study session exists for this interval.'
        USING ERRCODE = 'check_violation';
    END IF;

    -- Store local calendar date in user timezone so future TZ changes never rewrite historical instant semantics
    IF TG_OP = 'INSERT' OR NEW.started_at IS DISTINCT FROM OLD.started_at THEN
      NEW.session_date := (NEW.started_at AT TIME ZONE COALESCE(v_user_tz, 'UTC'))::date;
    END IF;
  END IF;

  IF NEW.session_date > ((pg_catalog.now() AT TIME ZONE COALESCE(v_user_tz, 'UTC'))::date + 1) THEN
    RAISE EXCEPTION 'Study session date cannot be placed more than one day in the future.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_study_session_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER study_sessions_validate_row
  BEFORE INSERT OR UPDATE ON public.study_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_study_session_row();

-- 4f. Active timer validation
CREATE OR REPLACE FUNCTION private.validate_active_timer_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_target_rec public.learning_targets;
  v_plan_owner UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot start a timer for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = NEW.concept_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Study timers can only attach published canonical concepts.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer active timer ownership.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.target_id IS NOT NULL THEN
    SELECT * INTO v_target_rec
    FROM public.learning_targets AS lt
    WHERE lt.id = NEW.target_id;
    IF NOT FOUND OR v_target_rec.user_id <> NEW.user_id THEN
      RAISE EXCEPTION 'Timer target must belong to the same user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    NEW.plan_id := v_target_rec.plan_id;
    NEW.concept_id := v_target_rec.concept_id;
  ELSIF NEW.plan_id IS NOT NULL THEN
    SELECT p.user_id INTO v_plan_owner
    FROM public.learning_plans AS p
    WHERE p.id = NEW.plan_id;
    IF v_plan_owner IS NULL OR v_plan_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Timer plan must belong to the same user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_active_timer_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER active_study_timers_validate_row
  BEFORE INSERT OR UPDATE ON public.active_study_timers
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_active_timer_row();

-- 4g. Learning goals validation trigger
CREATE TRIGGER learning_goals_enforce_ownership
  BEFORE INSERT OR UPDATE ON public.learning_goals
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_learning_ownership();

-- 4h. Private user notes validation trigger
CREATE OR REPLACE FUNCTION private.validate_user_note_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_clean_tags TEXT[] := '{}'::text[];
  v_tag TEXT;
  v_plan_owner UUID;
  v_target_owner UUID;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create personal notes for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s personal notes.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.plan_id IS NOT NULL THEN
    SELECT p.user_id INTO v_plan_owner FROM public.learning_plans AS p WHERE p.id = NEW.plan_id;
    IF v_plan_owner IS NULL OR v_plan_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Note plan association must belong to the same learner.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.target_id IS NOT NULL THEN
    SELECT lt.user_id INTO v_target_owner FROM public.learning_targets AS lt WHERE lt.id = NEW.target_id;
    IF v_target_owner IS NULL OR v_target_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Note target association must belong to the same learner.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.domain_id IS DISTINCT FROM OLD.domain_id THEN
    IF NEW.domain_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.domains AS d WHERE d.id = NEW.domain_id AND d.status = 'published'
    ) THEN
      RAISE EXCEPTION 'Notes can only link to published knowledge domains.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.concept_id IS DISTINCT FROM OLD.concept_id THEN
    IF NEW.concept_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = NEW.concept_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Notes can only link to published canonical concepts.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.resource_id IS DISTINCT FROM OLD.resource_id THEN
    IF NEW.resource_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.resources AS r WHERE r.id = NEW.resource_id AND r.status = 'verified'
    ) THEN
      RAISE EXCEPTION 'Notes can only link to verified resources.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.tags IS NOT NULL THEN
    FOREACH v_tag IN ARRAY NEW.tags
    LOOP
      v_tag := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_tag, '')));
      IF v_tag <> '' AND pg_catalog.char_length(v_tag) <= 40 AND NOT (v_tag = ANY(v_clean_tags)) THEN
        v_clean_tags := pg_catalog.array_append(v_clean_tags, v_tag);
      END IF;
      EXIT WHEN pg_catalog.array_length(v_clean_tags, 1) >= 15;
    END LOOP;
  END IF;

  NEW.tags := COALESCE(v_clean_tags, '{}'::text[]);
  NEW.title := pg_catalog.btrim(NEW.title);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_user_note_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER user_notes_validate_row
  BEFORE INSERT OR UPDATE ON public.user_notes
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_user_note_row();

-- 4i. Bookmarks validation trigger
CREATE OR REPLACE FUNCTION private.validate_bookmark_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_exists BOOLEAN := FALSE;
BEGIN
  v_uid := auth.uid();
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_uid;
    END IF;
    IF NEW.user_id IS NULL OR (v_uid IS NOT NULL AND NEW.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot create bookmarks for another user.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR (v_uid IS NOT NULL AND OLD.user_id <> v_uid) THEN
      RAISE EXCEPTION 'Cannot transfer or modify another user''s bookmark.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.entity_type <> OLD.entity_type OR NEW.entity_id <> OLD.entity_id THEN
      RAISE EXCEPTION 'Bookmark target cannot be changed after creation.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.entity_type = 'domain' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.domains AS d WHERE d.id = NEW.entity_id AND d.status = 'published'
      ) INTO v_exists;
    ELSIF NEW.entity_type = 'concept' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.concepts AS c
        WHERE c.id = NEW.entity_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
      ) INTO v_exists;
    ELSIF NEW.entity_type = 'resource' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.resources AS r WHERE r.id = NEW.entity_id AND r.status = 'verified'
      ) INTO v_exists;
    END IF;

    IF NOT v_exists THEN
      RAISE EXCEPTION 'Bookmarked % (%) does not exist or is not published/verified.',
        NEW.entity_type, NEW.entity_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  NEW.category_label := pg_catalog.btrim(COALESCE(NEW.category_label, ''));
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.validate_bookmark_row() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER bookmarks_validate_row
  BEFORE INSERT OR UPDATE ON public.bookmarks
  FOR EACH ROW
  EXECUTE FUNCTION private.validate_bookmark_row();

-- 5. Least-privilege grants & strict user-private RLS policies
ALTER TABLE public.learning_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_study_timers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learning_plans FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.learning_targets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.user_progress FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.learning_estimates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.study_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.active_study_timers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.learning_goals FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.user_notes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.bookmarks FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_targets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_progress TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_estimates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.active_study_timers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_goals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_notes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bookmarks TO authenticated;

GRANT ALL ON TABLE public.learning_plans TO service_role;
GRANT ALL ON TABLE public.learning_targets TO service_role;
GRANT ALL ON TABLE public.user_progress TO service_role;
GRANT ALL ON TABLE public.learning_estimates TO service_role;
GRANT ALL ON TABLE public.study_sessions TO service_role;
GRANT ALL ON TABLE public.active_study_timers TO service_role;
GRANT ALL ON TABLE public.learning_goals TO service_role;
GRANT ALL ON TABLE public.user_notes TO service_role;
GRANT ALL ON TABLE public.bookmarks TO service_role;

CREATE POLICY learning_plans_owner_all ON public.learning_plans
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY learning_targets_owner_all ON public.learning_targets
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_progress_owner_all ON public.user_progress
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY learning_estimates_owner_all ON public.learning_estimates
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY study_sessions_owner_all ON public.study_sessions
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY active_study_timers_owner_all ON public.active_study_timers
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY learning_goals_owner_all ON public.learning_goals
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_notes_owner_all ON public.user_notes
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY bookmarks_owner_all ON public.bookmarks
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- 6. SECURITY INVOKER RPCs (strictly scoped to auth.uid(); no cross-user disclosure)

-- 6a. Reorder targets cleanly within one owned learning plan
CREATE OR REPLACE FUNCTION public.reorder_learning_targets(
  p_plan_id UUID,
  p_target_ids UUID[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_existing_count INTEGER;
  v_matching_count INTEGER;
  v_distinct_count INTEGER;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to reorder learning targets.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.learning_plans AS p WHERE p.id = p_plan_id AND p.user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Learning plan not found or access denied.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT pg_catalog.count(*)::INTEGER INTO v_existing_count
  FROM public.learning_targets AS lt
  WHERE lt.plan_id = p_plan_id AND lt.user_id = v_uid;

  SELECT
    pg_catalog.count(*)::INTEGER,
    pg_catalog.count(DISTINCT x.id)::INTEGER
  INTO v_matching_count, v_distinct_count
  FROM pg_catalog.unnest(COALESCE(p_target_ids, ARRAY[]::UUID[])) AS x(id)
  INNER JOIN public.learning_targets AS lt
    ON lt.id = x.id AND lt.plan_id = p_plan_id AND lt.user_id = v_uid;

  IF v_existing_count <> COALESCE(pg_catalog.array_length(p_target_ids, 1), 0)
     OR v_existing_count <> v_matching_count
     OR v_existing_count <> v_distinct_count THEN
    RAISE EXCEPTION 'Target reorder payload must list each target in this plan exactly once.'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.learning_targets AS lt
  SET display_order = ord.pos
  FROM (
    SELECT t_id, ord_idx::INTEGER AS pos
    FROM pg_catalog.unnest(p_target_ids) WITH ORDINALITY AS u(t_id, ord_idx)
  ) AS ord
  WHERE lt.id = ord.t_id
    AND lt.plan_id = p_plan_id
    AND lt.user_id = v_uid;

  RETURN v_existing_count;
END;
$$;

REVOKE ALL ON FUNCTION public.reorder_learning_targets(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_learning_targets(UUID, UUID[]) TO authenticated, service_role;

-- 6b. Check prerequisite completion status for any concept for the signed-in user
CREATE OR REPLACE FUNCTION public.check_concept_prerequisites(p_concept_id UUID)
RETURNS TABLE (
  prerequisite_concept_id UUID,
  prerequisite_slug TEXT,
  prerequisite_name TEXT,
  relationship_type TEXT,
  user_status TEXT,
  is_completed BOOLEAN,
  is_available BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to inspect prerequisite progress.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    cr.target_concept_id AS prerequisite_concept_id,
    c.slug AS prerequisite_slug,
    COALESCE(c.name, 'Archived or unavailable prerequisite') AS prerequisite_name,
    cr.relationship_type,
    COALESCE(up.status, 'not_started') AS user_status,
    (COALESCE(up.status, 'not_started') = 'completed') AS is_completed,
    (c.id IS NOT NULL) AS is_available
  FROM public.concept_relationships AS cr
  LEFT JOIN public.concepts AS c
    ON c.id = cr.target_concept_id
  LEFT JOIN public.user_progress AS up
    ON up.user_id = v_uid AND up.concept_id = cr.target_concept_id
  WHERE cr.source_concept_id = p_concept_id
    AND cr.relationship_type IN ('prerequisite', 'depends_on')
  ORDER BY COALESCE(c.name, 'zzz') ASC, cr.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.check_concept_prerequisites(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_concept_prerequisites(UUID) TO authenticated, service_role;

-- 6c. Dashboard summary metrics with strict user timezone calendar boundaries
CREATE OR REPLACE FUNCTION public.get_learning_dashboard_summary(
  p_as_of TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  user_timezone TEXT,
  local_today DATE,
  week_start DATE,
  week_end DATE,
  month_start DATE,
  month_end DATE,
  total_study_minutes INTEGER,
  week_study_minutes INTEGER,
  month_study_minutes INTEGER,
  trailing_28d_minutes INTEGER,
  trailing_28d_active_days INTEGER,
  trailing_28d_session_count INTEGER,
  active_plans_count INTEGER,
  planned_plans_count INTEGER,
  completed_plans_count INTEGER,
  paused_plans_count INTEGER,
  archived_plans_count INTEGER,
  planned_topics_count INTEGER,
  concepts_not_started_count INTEGER,
  concepts_in_progress_count INTEGER,
  concepts_completed_count INTEGER,
  concepts_paused_count INTEGER,
  concepts_blocked_count INTEGER,
  total_planned_minutes INTEGER,
  total_remaining_minutes INTEGER,
  daily_series JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_tz TEXT;
  v_now TIMESTAMPTZ;
  v_today DATE;
  v_week_start DATE;
  v_week_end DATE;
  v_month_start DATE;
  v_month_end DATE;
  v_trailing_start DATE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to load personal learning summary.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_tz := private.get_caller_timezone();
  v_now := COALESCE(p_as_of, pg_catalog.now());
  v_today := (v_now AT TIME ZONE v_tz)::date;
  v_week_start := pg_catalog.date_trunc('week', v_today::timestamp)::date;
  v_week_end := v_week_start + 6;
  v_month_start := pg_catalog.date_trunc('month', v_today::timestamp)::date;
  v_month_end := (pg_catalog.date_trunc('month', v_today::timestamp) + INTERVAL '1 month - 1 day')::date;
  v_trailing_start := v_today - 27;

  RETURN QUERY
  WITH user_sessions AS (
    SELECT
      ss.id,
      ss.plan_id,
      ss.concept_id,
      ss.duration_minutes,
      CASE
        WHEN ss.started_at IS NOT NULL THEN (ss.started_at AT TIME ZONE v_tz)::date
        ELSE ss.session_date
      END AS effective_local_date,
      ss.started_at
    FROM public.study_sessions AS ss
    WHERE ss.user_id = v_uid
  ),
  session_totals AS (
    SELECT
      COALESCE(pg_catalog.sum(us.duration_minutes), 0)::INTEGER AS total_mins,
      COALESCE(
        pg_catalog.sum(us.duration_minutes) FILTER (
          WHERE (
            us.started_at IS NOT NULL
            AND us.started_at >= (v_week_start::timestamp AT TIME ZONE v_tz)
            AND us.started_at < ((v_week_end + 1)::timestamp AT TIME ZONE v_tz)
          ) OR (
            us.started_at IS NULL
            AND us.effective_local_date BETWEEN v_week_start AND v_week_end
          )
        ),
        0
      )::INTEGER AS week_mins,
      COALESCE(
        pg_catalog.sum(us.duration_minutes) FILTER (
          WHERE (
            us.started_at IS NOT NULL
            AND us.started_at >= (v_month_start::timestamp AT TIME ZONE v_tz)
            AND us.started_at < ((v_month_end + 1)::timestamp AT TIME ZONE v_tz)
          ) OR (
            us.started_at IS NULL
            AND us.effective_local_date BETWEEN v_month_start AND v_month_end
          )
        ),
        0
      )::INTEGER AS month_mins,
      COALESCE(
        pg_catalog.sum(us.duration_minutes) FILTER (
          WHERE us.effective_local_date BETWEEN v_trailing_start AND v_today
        ),
        0
      )::INTEGER AS t28_mins,
      pg_catalog.count(DISTINCT us.effective_local_date) FILTER (
        WHERE us.effective_local_date BETWEEN v_trailing_start AND v_today
      )::INTEGER AS t28_days,
      pg_catalog.count(*) FILTER (
        WHERE us.effective_local_date BETWEEN v_trailing_start AND v_today
      )::INTEGER AS t28_sessions
    FROM user_sessions AS us
  ),
  plan_counts AS (
    SELECT
      pg_catalog.count(*) FILTER (WHERE lp.status = 'active')::INTEGER AS active_cnt,
      pg_catalog.count(*) FILTER (WHERE lp.status = 'planned')::INTEGER AS planned_cnt,
      pg_catalog.count(*) FILTER (WHERE lp.status = 'completed')::INTEGER AS completed_cnt,
      pg_catalog.count(*) FILTER (WHERE lp.status = 'paused')::INTEGER AS paused_cnt,
      pg_catalog.count(*) FILTER (WHERE lp.status = 'archived')::INTEGER AS archived_cnt
    FROM public.learning_plans AS lp
    WHERE lp.user_id = v_uid
  ),
  -- Resolved concept-target time metrics scoped per active/planned/paused plan target cleanly
  non_archived_targets AS (
    SELECT
      lt.id AS target_id,
      lt.plan_id,
      lt.concept_id,
      lt.status AS target_status,
      COALESCE(
        lt.estimated_minutes,
        le.estimated_minutes,
        cr.estimated_minutes,
        c.estimated_minutes,
        0
      )::INTEGER AS resolved_est_mins,
      COALESCE((
        SELECT pg_catalog.sum(ss2.duration_minutes)
        FROM public.study_sessions AS ss2
        WHERE ss2.user_id = v_uid
          AND ss2.target_id = lt.id
      ), 0)::INTEGER AS target_actual_mins
    FROM public.learning_targets AS lt
    INNER JOIN public.learning_plans AS lp
      ON lp.id = lt.plan_id AND lp.user_id = v_uid
    LEFT JOIN public.learning_estimates AS le
      ON le.user_id = v_uid AND le.concept_id = lt.concept_id
    LEFT JOIN public.concepts AS c
      ON c.id = lt.concept_id
    LEFT JOIN public.concept_revisions AS cr
      ON cr.id = c.published_revision_id
    WHERE lt.user_id = v_uid
      AND lp.status IN ('planned', 'active', 'paused')
  ),
  plan_level_fallbacks AS (
    SELECT
      COALESCE(pg_catalog.sum(lp.planned_minutes), 0)::INTEGER AS fallback_planned_mins
    FROM public.learning_plans AS lp
    WHERE lp.user_id = v_uid
      AND lp.status IN ('planned', 'active', 'paused')
      AND NOT EXISTS (
        SELECT 1 FROM public.learning_targets AS lt2 WHERE lt2.plan_id = lp.id
      )
  ),
  effort_totals AS (
    SELECT
      (
        COALESCE((SELECT pg_catalog.sum(nat.resolved_est_mins) FROM non_archived_targets AS nat), 0)
        + (SELECT plf.fallback_planned_mins FROM plan_level_fallbacks AS plf)
      )::INTEGER AS planned_mins,
      (
        COALESCE(
          (
            SELECT pg_catalog.sum(GREATEST(0, nat.resolved_est_mins - nat.target_actual_mins))
            FROM non_archived_targets AS nat
            WHERE nat.target_status <> 'completed'
          ),
          0
        )
        + (SELECT plf.fallback_planned_mins FROM plan_level_fallbacks AS plf)
      )::INTEGER AS remaining_mins,
      (SELECT pg_catalog.count(DISTINCT nat.concept_id)::INTEGER FROM non_archived_targets AS nat) AS planned_concepts,
      (SELECT pg_catalog.count(DISTINCT nat.concept_id) FILTER (WHERE nat.target_status = 'blocked')::INTEGER FROM non_archived_targets AS nat) AS blocked_concepts
    ),
  progress_counts AS (
    SELECT
      pg_catalog.count(*) FILTER (WHERE up.status = 'not_started')::INTEGER AS not_started_cnt,
      pg_catalog.count(*) FILTER (WHERE up.status = 'in_progress')::INTEGER AS in_progress_cnt,
      pg_catalog.count(*) FILTER (WHERE up.status = 'completed')::INTEGER AS completed_cnt,
      pg_catalog.count(*) FILTER (WHERE up.status = 'paused')::INTEGER AS paused_cnt
    FROM public.user_progress AS up
    WHERE up.user_id = v_uid
  ),
  days_14 AS (
    SELECT
      d_series.day_date,
      COALESCE(
        (
          SELECT pg_catalog.sum(us.duration_minutes)::INTEGER
          FROM user_sessions AS us
          WHERE us.effective_local_date = d_series.day_date
        ),
        0
      ) AS day_mins
    FROM pg_catalog.generate_series(v_today - 13, v_today, INTERVAL '1 day') AS d_series(day_date)
  ),
  daily_json AS (
    SELECT COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'date', pg_catalog.to_char(d.day_date, 'YYYY-MM-DD'),
          'minutes', d.day_mins
        )
        ORDER BY d.day_date ASC
      ),
      '[]'::jsonb
    ) AS series
    FROM days_14 AS d
  )
  SELECT
    v_tz,
    v_today,
    v_week_start,
    v_week_end,
    v_month_start,
    v_month_end,
    st.total_mins,
    st.week_mins,
    st.month_mins,
    st.t28_mins,
    st.t28_days,
    st.t28_sessions,
    pc.active_cnt,
    pc.planned_cnt,
    pc.completed_cnt,
    pc.paused_cnt,
    pc.archived_cnt,
    et.planned_concepts,
    pgc.not_started_cnt,
    pgc.in_progress_cnt,
    pgc.completed_cnt,
    pgc.paused_cnt,
    et.blocked_concepts,
    et.planned_mins,
    et.remaining_mins,
    dj.series
  FROM session_totals AS st
  CROSS JOIN plan_counts AS pc
  CROSS JOIN effort_totals AS et
  CROSS JOIN progress_counts AS pgc
  CROSS JOIN daily_json AS dj;
END;
$$;

REVOKE ALL ON FUNCTION public.get_learning_dashboard_summary(TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_learning_dashboard_summary(TIMESTAMPTZ)
  TO authenticated, service_role;

-- 6d. Plan list summaries (each plan counts ONLY sessions with ss.plan_id = plan.id)
CREATE OR REPLACE FUNCTION public.list_learning_plan_summaries()
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  start_date DATE,
  target_date DATE,
  priority TEXT,
  status TEXT,
  planned_minutes_override INTEGER,
  derived_planned_minutes INTEGER,
  actual_minutes INTEGER,
  remaining_minutes INTEGER,
  target_count INTEGER,
  completed_target_count INTEGER,
  in_progress_target_count INTEGER,
  paused_target_count INTEGER,
  blocked_target_count INTEGER,
  not_started_target_count INTEGER,
  time_progress_pct NUMERIC,
  topic_completion_pct NUMERIC,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to list personal learning plans.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  WITH target_stats AS (
    SELECT
      lt.plan_id,
      lt.id AS target_id,
      lt.status,
      COALESCE(
        lt.estimated_minutes,
        le.estimated_minutes,
        cr.estimated_minutes,
        c.estimated_minutes,
        0
      )::INTEGER AS est_mins,
      COALESCE((
        SELECT pg_catalog.sum(ss_t.duration_minutes)::INTEGER
        FROM public.study_sessions AS ss_t
        WHERE ss_t.user_id = v_uid AND ss_t.target_id = lt.id
      ), 0) AS target_actual_mins
    FROM public.learning_targets AS lt
    LEFT JOIN public.learning_estimates AS le
      ON le.user_id = v_uid AND le.concept_id = lt.concept_id
    LEFT JOIN public.concepts AS c
      ON c.id = lt.concept_id
    LEFT JOIN public.concept_revisions AS cr
      ON cr.id = c.published_revision_id
    WHERE lt.user_id = v_uid
  ),
  plan_target_agg AS (
    SELECT
      ts.plan_id,
      pg_catalog.count(*)::INTEGER AS target_cnt,
      pg_catalog.count(*) FILTER (WHERE ts.status = 'completed')::INTEGER AS completed_cnt,
      pg_catalog.count(*) FILTER (WHERE ts.status = 'in_progress')::INTEGER AS in_progress_cnt,
      pg_catalog.count(*) FILTER (WHERE ts.status = 'paused')::INTEGER AS paused_cnt,
      pg_catalog.count(*) FILTER (WHERE ts.status = 'blocked')::INTEGER AS blocked_cnt,
      pg_catalog.count(*) FILTER (WHERE ts.status = 'not_started')::INTEGER AS not_started_cnt,
      COALESCE(pg_catalog.sum(ts.est_mins), 0)::INTEGER AS sum_est_mins,
      COALESCE(
        pg_catalog.sum(GREATEST(0, ts.est_mins - ts.target_actual_mins)) FILTER (WHERE ts.status <> 'completed'),
        0
      )::INTEGER AS sum_rem_mins
    FROM target_stats AS ts
    GROUP BY ts.plan_id
  ),
  plan_session_agg AS (
    SELECT
      ss.plan_id,
      COALESCE(pg_catalog.sum(ss.duration_minutes), 0)::INTEGER AS sum_actual_mins
    FROM public.study_sessions AS ss
    WHERE ss.user_id = v_uid AND ss.plan_id IS NOT NULL
    GROUP BY ss.plan_id
  )
  SELECT
    lp.id,
    lp.title,
    lp.description,
    lp.start_date,
    lp.target_date,
    lp.priority,
    lp.status,
    lp.planned_minutes AS planned_minutes_override,
    CASE
      WHEN COALESCE(pta.target_cnt, 0) > 0 THEN COALESCE(pta.sum_est_mins, 0)
      ELSE COALESCE(lp.planned_minutes, 0)
    END::INTEGER AS derived_planned_minutes,
    COALESCE(psa.sum_actual_mins, 0)::INTEGER AS actual_minutes,
    CASE
      WHEN COALESCE(pta.target_cnt, 0) > 0 THEN COALESCE(pta.sum_rem_mins, 0)
      ELSE GREATEST(0, COALESCE(lp.planned_minutes, 0) - COALESCE(psa.sum_actual_mins, 0))
    END::INTEGER AS remaining_minutes,
    COALESCE(pta.target_cnt, 0)::INTEGER AS target_count,
    COALESCE(pta.completed_cnt, 0)::INTEGER AS completed_target_count,
    COALESCE(pta.in_progress_cnt, 0)::INTEGER AS in_progress_target_count,
    COALESCE(pta.paused_cnt, 0)::INTEGER AS paused_target_count,
    COALESCE(pta.blocked_cnt, 0)::INTEGER AS blocked_target_count,
    COALESCE(pta.not_started_cnt, 0)::INTEGER AS not_started_target_count,
    CASE
      WHEN (CASE WHEN COALESCE(pta.target_cnt, 0) > 0 THEN COALESCE(pta.sum_est_mins, 0) ELSE COALESCE(lp.planned_minutes, 0) END) > 0
      THEN pg_catalog.round(
        (COALESCE(psa.sum_actual_mins, 0)::numeric /
         (CASE WHEN COALESCE(pta.target_cnt, 0) > 0 THEN pta.sum_est_mins ELSE lp.planned_minutes END)) * 100.0,
        1
      )
      ELSE NULL
    END AS time_progress_pct,
    CASE
      WHEN COALESCE(pta.target_cnt, 0) > 0
      THEN pg_catalog.round((COALESCE(pta.completed_cnt, 0)::numeric / pta.target_cnt) * 100.0, 1)
      ELSE NULL
    END AS topic_completion_pct,
    lp.created_at,
    lp.updated_at,
    lp.completed_at,
    lp.archived_at
  FROM public.learning_plans AS lp
  LEFT JOIN plan_target_agg AS pta ON pta.plan_id = lp.id
  LEFT JOIN plan_session_agg AS psa ON psa.plan_id = lp.id
  WHERE lp.user_id = v_uid
  ORDER BY
    CASE lp.status
      WHEN 'active' THEN 1
      WHEN 'planned' THEN 2
      WHEN 'paused' THEN 3
      WHEN 'completed' THEN 4
      ELSE 5
    END ASC,
    lp.updated_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_learning_plan_summaries() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_learning_plan_summaries() TO authenticated, service_role;

-- 6e. Detailed targets for a single plan including estimates, actuals, and canonical prerequisite checks
CREATE OR REPLACE FUNCTION public.list_plan_targets_detailed(p_plan_id UUID)
RETURNS TABLE (
  id UUID,
  plan_id UUID,
  concept_id UUID,
  concept_slug TEXT,
  concept_name TEXT,
  concept_canonical_id TEXT,
  concept_is_available BOOLEAN,
  display_order INTEGER,
  explicit_estimated_minutes INTEGER,
  resolved_estimated_minutes INTEGER,
  estimate_source TEXT,
  actual_minutes INTEGER,
  remaining_minutes INTEGER,
  priority TEXT,
  target_date DATE,
  status TEXT,
  notes TEXT,
  user_concept_status TEXT,
  prerequisites JSONB,
  incomplete_prerequisite_count INTEGER,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to inspect learning plan targets.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.learning_plans AS lp WHERE lp.id = p_plan_id AND lp.user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Learning plan not found or access denied.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    lt.id,
    lt.plan_id,
    lt.concept_id,
    COALESCE(c.slug, '') AS concept_slug,
    COALESCE(c.name, 'Archived or unavailable concept') AS concept_name,
    COALESCE(c.canonical_id, '') AS concept_canonical_id,
    (c.id IS NOT NULL) AS concept_is_available,
    lt.display_order,
    lt.estimated_minutes AS explicit_estimated_minutes,
    COALESCE(
      lt.estimated_minutes,
      le.estimated_minutes,
      cr.estimated_minutes,
      c.estimated_minutes,
      0
    )::INTEGER AS resolved_estimated_minutes,
    CASE
      WHEN lt.estimated_minutes IS NOT NULL THEN 'target'
      WHEN le.estimated_minutes IS NOT NULL THEN 'user_estimate'
      WHEN cr.estimated_minutes IS NOT NULL OR c.estimated_minutes IS NOT NULL THEN 'concept_default'
      ELSE 'unestimated'
    END AS estimate_source,
    COALESCE((
      SELECT pg_catalog.sum(ss.duration_minutes)::INTEGER
      FROM public.study_sessions AS ss
      WHERE ss.user_id = v_uid AND ss.target_id = lt.id
    ), 0) AS actual_minutes,
    CASE
      WHEN lt.status = 'completed' THEN 0
      ELSE GREATEST(
        0,
        COALESCE(lt.estimated_minutes, le.estimated_minutes, cr.estimated_minutes, c.estimated_minutes, 0)
        - COALESCE((
          SELECT pg_catalog.sum(ss.duration_minutes)::INTEGER
          FROM public.study_sessions AS ss
          WHERE ss.user_id = v_uid AND ss.target_id = lt.id
        ), 0)
      )
    END::INTEGER AS remaining_minutes,
    lt.priority,
    lt.target_date,
    lt.status,
    lt.notes,
    COALESCE(up.status, 'not_started') AS user_concept_status,
    COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'conceptId', rel.target_concept_id,
          'slug', COALESCE(pc.slug, ''),
          'name', COALESCE(pc.name, 'Archived or unavailable prerequisite'),
          'relationshipType', rel.relationship_type,
          'status', COALESCE(pup.status, 'not_started'),
          'isCompleted', (COALESCE(pup.status, 'not_started') = 'completed'),
          'isAvailable', (pc.id IS NOT NULL)
        )
        ORDER BY COALESCE(pc.name, 'zzz') ASC
      )
      FROM public.concept_relationships AS rel
      LEFT JOIN public.concepts AS pc ON pc.id = rel.target_concept_id
      LEFT JOIN public.user_progress AS pup ON pup.user_id = v_uid AND pup.concept_id = rel.target_concept_id
      WHERE rel.source_concept_id = lt.concept_id
        AND rel.relationship_type IN ('prerequisite', 'depends_on')
    ), '[]'::jsonb) AS prerequisites,
    COALESCE((
      SELECT pg_catalog.count(*)::INTEGER
      FROM public.concept_relationships AS rel2
      LEFT JOIN public.user_progress AS pup2 ON pup2.user_id = v_uid AND pup2.concept_id = rel2.target_concept_id
      WHERE rel2.source_concept_id = lt.concept_id
        AND rel2.relationship_type IN ('prerequisite', 'depends_on')
        AND COALESCE(pup2.status, 'not_started') <> 'completed'
    ), 0) AS incomplete_prerequisite_count,
    lt.started_at,
    lt.completed_at,
    lt.created_at,
    lt.updated_at
  FROM public.learning_targets AS lt
  LEFT JOIN public.concepts AS c ON c.id = lt.concept_id
  LEFT JOIN public.concept_revisions AS cr ON cr.id = c.published_revision_id
  LEFT JOIN public.learning_estimates AS le ON le.user_id = v_uid AND le.concept_id = lt.concept_id
  LEFT JOIN public.user_progress AS up ON up.user_id = v_uid AND up.concept_id = lt.concept_id
  WHERE lt.plan_id = p_plan_id
    AND lt.user_id = v_uid
  ORDER BY lt.display_order ASC, lt.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_plan_targets_detailed(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_plan_targets_detailed(UUID) TO authenticated, service_role;

-- 6f. Evaluate weekly & monthly goals in user's local calendar timezone without double counting
CREATE OR REPLACE FUNCTION public.evaluate_learning_goals(
  p_as_of TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  period_type TEXT,
  goal_type TEXT,
  target_value NUMERIC,
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN,
  actual_value NUMERIC,
  remaining_value NUMERIC,
  delta_value NUMERIC,
  completion_pct NUMERIC,
  is_achieved BOOLEAN,
  user_timezone TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_tz TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to evaluate personal learning goals.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_tz := private.get_caller_timezone();

  RETURN QUERY
  WITH goal_actuals AS (
    SELECT
      g.*,
      CASE
        WHEN g.goal_type = 'study_time' THEN
          pg_catalog.round(
            COALESCE((
              SELECT pg_catalog.sum(ss.duration_minutes)
              FROM public.study_sessions AS ss
              WHERE ss.user_id = v_uid
                AND (
                  (
                    ss.started_at IS NOT NULL
                    AND ss.started_at >= (g.start_date::timestamp AT TIME ZONE v_tz)
                    AND ss.started_at < ((g.end_date + 1)::timestamp AT TIME ZONE v_tz)
                  )
                  OR (
                    ss.started_at IS NULL
                    AND ss.session_date BETWEEN g.start_date AND g.end_date
                  )
                )
            ), 0)::numeric / 60.0,
            2
          )
        WHEN g.goal_type = 'study_days' THEN
          COALESCE((
            SELECT pg_catalog.count(
              DISTINCT CASE
                WHEN ss.started_at IS NOT NULL THEN (ss.started_at AT TIME ZONE v_tz)::date
                ELSE ss.session_date
              END
            )
            FROM public.study_sessions AS ss
            WHERE ss.user_id = v_uid
              AND (
                (
                  ss.started_at IS NOT NULL
                  AND ss.started_at >= (g.start_date::timestamp AT TIME ZONE v_tz)
                  AND ss.started_at < ((g.end_date + 1)::timestamp AT TIME ZONE v_tz)
                )
                OR (
                  ss.started_at IS NULL
                  AND ss.session_date BETWEEN g.start_date AND g.end_date
                )
              )
          ), 0)::numeric
        WHEN g.goal_type = 'concept_completion' THEN
          COALESCE((
            SELECT pg_catalog.count(DISTINCT up.concept_id)
            FROM public.user_progress AS up
            WHERE up.user_id = v_uid
              AND up.status = 'completed'
              AND up.completed_at IS NOT NULL
              AND up.completed_at >= (g.start_date::timestamp AT TIME ZONE v_tz)
              AND up.completed_at < ((g.end_date + 1)::timestamp AT TIME ZONE v_tz)
          ), 0)::numeric
        ELSE
          COALESCE((
            SELECT pg_catalog.count(DISTINCT lp.id)
            FROM public.learning_plans AS lp
            WHERE lp.user_id = v_uid
              AND lp.status = 'completed'
              AND lp.completed_at IS NOT NULL
              AND lp.completed_at >= (g.start_date::timestamp AT TIME ZONE v_tz)
              AND lp.completed_at < ((g.end_date + 1)::timestamp AT TIME ZONE v_tz)
          ), 0)::numeric
      END AS computed_actual
    FROM public.learning_goals AS g
    WHERE g.user_id = v_uid
  )
  SELECT
    ga.id,
    ga.title,
    ga.period_type,
    ga.goal_type,
    ga.target_value,
    ga.start_date,
    ga.end_date,
    ga.is_active,
    ga.computed_actual AS actual_value,
    GREATEST(0, ga.target_value - ga.computed_actual) AS remaining_value,
    (ga.computed_actual - ga.target_value) AS delta_value,
    CASE
      WHEN ga.target_value > 0 THEN pg_catalog.round((ga.computed_actual / ga.target_value) * 100.0, 1)
      ELSE NULL
    END AS completion_pct,
    (ga.computed_actual >= ga.target_value) AS is_achieved,
    v_tz AS user_timezone,
    ga.created_at,
    ga.updated_at
  FROM goal_actuals AS ga
  ORDER BY ga.is_active DESC, ga.start_date DESC, ga.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_learning_goals(TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_learning_goals(TIMESTAMPTZ) TO authenticated, service_role;

-- 6g. List caller's bookmarks joined cleanly with canonical entities under caller RLS
CREATE OR REPLACE FUNCTION public.list_user_bookmarks(p_entity_type TEXT DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  entity_type TEXT,
  entity_id UUID,
  category_label TEXT,
  entity_title TEXT,
  entity_slug TEXT,
  destination_route TEXT,
  is_available BOOLEAN,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to list bookmarks.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    b.entity_type,
    b.entity_id,
    b.category_label,
    CASE
      WHEN b.entity_type = 'domain' THEN COALESCE(d.name, 'Archived or unavailable domain')
      WHEN b.entity_type = 'concept' THEN COALESCE(c.name, 'Archived or unavailable concept')
      ELSE COALESCE(r.title, 'Archived or unavailable resource')
    END AS entity_title,
    CASE
      WHEN b.entity_type = 'domain' THEN COALESCE(d.slug, '')
      WHEN b.entity_type = 'concept' THEN COALESCE(c.slug, '')
      ELSE COALESCE(r.slug, '')
    END AS entity_slug,
    CASE
      WHEN b.entity_type = 'domain' AND d.slug IS NOT NULL THEN '/domains/' || d.slug
      WHEN b.entity_type = 'concept' AND c.slug IS NOT NULL THEN '/concepts/' || c.slug
      WHEN b.entity_type = 'resource' AND r.slug IS NOT NULL THEN '/resources/' || r.slug
      ELSE NULL
    END AS destination_route,
    (d.id IS NOT NULL OR c.id IS NOT NULL OR r.id IS NOT NULL) AS is_available,
    b.created_at
  FROM public.bookmarks AS b
  LEFT JOIN public.domains AS d
    ON b.entity_type = 'domain' AND d.id = b.entity_id
  LEFT JOIN public.concepts AS c
    ON b.entity_type = 'concept' AND c.id = b.entity_id
  LEFT JOIN public.resources AS r
    ON b.entity_type = 'resource' AND r.id = b.entity_id
  WHERE b.user_id = v_uid
    AND (p_entity_type IS NULL OR b.entity_type = p_entity_type)
  ORDER BY b.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_user_bookmarks(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_user_bookmarks(TEXT) TO authenticated, service_role;
