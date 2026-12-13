# CyberNexus — Backup and Disaster Recovery Runbook (`BACKUP_AND_RECOVERY.md`)

**Last Verified:** December 5, 2026 (Isolated Local PostgreSQL 17 Restoration Drill Passed)  
**Target Database:** Supabase PostgreSQL (schemas: `public`, `private`, `auth`, `extensions`, `storage`, etc.)

---

## 1. Backup Strategy, Retention & Objectives

| Parameter | Baseline Policy (Zero-Budget / Personal Release 0.1) | Notes / Production Target |
| --- | --- | --- |
| **Logical Backup Tool** | `pg_dump` custom archive (`-Fc`) + committed SQL migrations (`supabase/migrations/`) | Hosted Supabase Pro enables daily automated backups + PITR; free tier relies on scheduled logical `pg_dump` exports. |
| **Recommended Frequency** | Daily automated export (off-peak UTC) + pre-migration manual snapshot | Must run before applying any production schema migration. |
| **Retention** | 7 daily + 4 weekly compressed dumps (`*.dump`) | Store encrypted outside the Git repository and outside host disk only. |
| **Storage & Access Restrictions** | Private encrypted cloud bucket or offline encrypted backup volume | Never commit database dumps, credentials, or `.env` files to Git; restrict restore privileges to database administrators (`supabase_admin` / service credentials). |
| **Recovery Point Objective (RPO)** | **24 hours** (scheduled daily logical dump) | Up to minutes if Supabase PITR is later enabled. |
| **Recovery Time Objective (RTO)** | **<= 30 minutes** (schema + logical dump restore + Vercel/Cloudflare env reconnect) | Measured logical restore in local drill completed in `8.06s` on baseline corpus. |

### Configuration & Migration Recovery
- **Schema & Policies:** 100% version-controlled cleanly across the 7 migrations in `supabase/migrations/` (`20261203000100` through `20261205000100`).
- **Frontend Deployment:** Immutable build from Git (`npm ci && npm run build`) paired with Cloudflare Pages environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).
- **Supabase Auth Settings:** Documented SMTP configuration, Site URL, and allowed Redirect URLs in `docs/DEPLOYMENT_GUIDE.md` must be restored alongside any new Supabase project.

---

## 2. Verified Backup & Restoration Procedure

### Important Operational Finding (Privilege Requirement During Supabase `pg_restore`)
During Phase 12 testing, executing `pg_restore` against a full-cluster Supabase PostgreSQL dump as the restricted `postgres` user raised `ERROR: must be able to SET ROLE "supabase_admin"` / `"supabase_auth_admin"` (`167` ownership/default-privilege warnings). Executing both `pg_dump` and `pg_restore` using the **`supabase_admin`** role (or filtering to application schemas with `--no-owner --no-acl` when migrating across hosted projects without `supabase_admin` superuser access) completed with **zero errors**.

### Standard Local / Container Recovery Commands
```bash
# 1. Create compressed backup archive (no credentials embedded)
pg_dump -U supabase_admin -d postgres -Fc -f cybernexus_backup.dump

# 2. Create clean isolated recovery target database
psql -U supabase_admin -d postgres -c "CREATE DATABASE cybernexus_recovery_drill;"

# 3. Restore schema, functions, RLS policies, extensions, auth records, and data
pg_restore -U supabase_admin -d cybernexus_recovery_drill cybernexus_backup.dump
```

---

## 3. Isolated Restoration Drill Verification Log (December 5, 2026)

An end-to-end backup and restoration drill was executed against a populated local PostgreSQL database (`supabase_db_CyberNexus`) restored into an isolated target database (`cybernexus_recovery_drill`):

- **Populated Test Dataset:** 2 `auth.users` & initialized `profiles`, administrator `user_roles` grant, 30 published `domains`, 1 published `concept` + `concept_revisions` + `search_documents` projection, 1 verified `resource` + `concept_resources` mapping, 1 `learning_plan` + `learning_target` + `study_session` + `user_note` + `bookmark`, 1 `ingestion_job`, and `audit_events`.
- **Backup Result:** `pg_dump -U supabase_admin -d postgres -Fc` produced a `929.9 KB` archive in **`0.17s`**.
- **Restore Result:** `pg_restore -U supabase_admin -d cybernexus_recovery_drill` completed in **`8.06s`** with **exit code `0`** and **0 errors**.
- **Post-Restore Integrity Query Output:**
  - `domain_count = 30`, `role_count = 2`
  - `restored_profiles = 2`, `restored_admin_role = 1`
  - `restored_concepts = 1`, `restored_resources = 1`, `restored_concept_resources = 1`
  - `restored_plans = 1`, `restored_sessions = 1`, `restored_notes = 1`, `restored_bookmarks = 1`
  - `restored_ingestion_jobs = 1`, `restored_audit_events = 23`, `search_rpc_hits = 2`
- **Cleanup:** Dropped `cybernexus_recovery_drill`, deleted temporary `/tmp/*.dump` files, and executed `npm run db:reset`.
