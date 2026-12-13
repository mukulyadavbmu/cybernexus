-- CyberNexus Local Development Seed
-- Ensures initial SRS v1.0 roles exist idempotently.
-- Does NOT create real user credentials or auto-promote any user to administrator.
--
-- To grant the local owner administrator role after registering locally:
--   INSERT INTO public.user_roles (user_id, role_id, assigned_by)
--   SELECT u.id, r.id, NULL
--   FROM auth.users u
--   CROSS JOIN public.roles r
--   WHERE u.email = 'your-local-owner-email@example.com'
--     AND r.key = 'administrator'
--   ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO public.roles (key, name, description)
VALUES
  ('learner', 'Learner', 'Standard authenticated learner with access to personal study records.'),
  ('administrator', 'Administrator', 'Privileged platform administrator for governance and security oversight.')
ON CONFLICT (key) DO NOTHING;
