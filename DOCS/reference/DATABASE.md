CYBERNEXUS

# Database Design

## Logical data model, entity catalogue, constraints, indexes, security and migration strategy

| Document ID | CNX-DB-001 |
| --- | --- |
| Version | 1.0 |
| Date | December 2, 2026 |
| Status | Draft - Pending Design Approval |
| Requirements baseline | SRS v1.0; PRD v1.0; Feasibility Study v1.1; System Design Document v1.0 |
| Product | CyberNexus |

PROJECT DOCUMENTATION

# 1. Purpose and design principles

This document defines the proposed PostgreSQL database design for CyberNexus. It is intended to guide schema migrations, application repositories, RLS policies, data validation, reporting and test fixtures.

- PostgreSQL is the canonical system of record for structured application data.

- Use UUID primary keys for application entities and explicit foreign keys for ordinary relationships.

- Separate canonical identities from versioned content and mutable workflow state.

- Keep one canonical concept page and express cross-domain reuse through relationship tables.

- Enforce important invariants in the database, not only in the UI.

- Keep private user records isolated by user ownership and RLS.

- Use a rebuildable search projection rather than making search documents the canonical source.

- Store large files in object storage, not in database text/blob columns.

# Document map

- Database schemas and naming conventions

- Entity catalogue and relationships

- Concept hierarchy and content revisions

- Resources and ingestion

- Search projection and indexing

- Learning and personal data

- Security policies and operational controls

- Migrations, backups and testing

# 2. Database platform and schemas

Initial platform: Supabase PostgreSQL. Supabase-managed schemas such as auth and storage remain provider-owned. Application tables should use a controlled application schema. If the initial deployment uses the public schema for Data API access, all exposed tables must have deliberate grants and RLS policies.

| Logical schema | Contents | Access approach |
| --- | --- | --- |
| public / app | Domains, concepts, content, resources, learning, tools, search projections and audit metadata. | Expose only what the application requires; enable RLS on exposed tables. |
| private | Restricted helper functions, internal processing metadata and privileged routines. | Not exposed through the Data API; execute only through controlled roles/functions. |
| auth | Supabase-managed users, identities and sessions. | Managed by Supabase Auth; do not modify provider-owned internals. |
| storage | Supabase-managed object metadata. | Use private buckets and Storage RLS policies for private artifacts. |

## 2.1 Naming and type conventions

- Tables and columns use snake_case and plural table names.

- Primary keys use UUID unless a documented external identifier is more appropriate.

- Timestamps use TIMESTAMPTZ and are stored in UTC.

- Calendar dates use DATE and are interpreted in the user’s configured timezone where relevant.

- Enumerated states use constrained text or PostgreSQL enum types; choose one convention consistently before migrations.

- Use NUMERIC for values requiring exact decimal representation and INTEGER for durations/counts.

- Avoid JSONB for fields that need frequent joins, permissions or relational integrity; use it for bounded metadata extensions.

# 3. Entity relationship overview

IDENTITY
  auth.users 1---1 profiles
  profiles 1---* user_roles *---1 roles

KNOWLEDGE
  domains 1---* concepts (primary domain)
  concepts 1---* concepts (parent-child)
  concepts *---* domains via concept_domain_memberships
  concepts 1---* concept_aliases
  concepts *---* concepts via concept_relationships
  concepts 1---* concept_revisions
  concept_revisions 1---* revision_workflow_events

RESOURCES & INGESTION
  resources 1---* resource_revisions
  concepts *---* resources via concept_resources
  resources 1---* resource_verifications
  ingestion_jobs 1---* ingestion_job_events
  ingestion_jobs 1---* ingestion_artifacts

LEARNING
  profiles 1---* learning_plans 1---* learning_plan_items *---1 concepts
  profiles 1---* study_sessions *---1 concepts
  profiles *---* concepts via user_progress / learning_estimates
  profiles 1---* learning_targets
  profiles 1---* user_notes / bookmarks

SEARCH & GOVERNANCE
  canonical entities -> search_documents (rebuildable projection)
  profiles 1---* audit_events (actor)

The diagram is a logical relationship summary. Exact foreign-key names, delete rules and constraint implementation must be captured in migrations.

# 4. Identity and role tables

| Table | Key columns | Rules |
| --- | --- | --- |
| profiles | id (PK/FK auth.users.id), display_name, timezone, avatar_path, created_at, updated_at | One profile per auth user. Deleting a user must follow the approved privacy/data-retention policy. |
| roles | id, name, description | Unique role name; seeded roles: learner, editor, reviewer, administrator. |
| user_roles | user_id, role_id, assigned_by, assigned_at | Composite unique/primary key (user_id, role_id). Role assignment restricted to administrators. |

| SECURITY NOTE Never accept user_roles, owner IDs or reviewer IDs as trusted values merely because they were supplied by the client. Derive actor identity from the authenticated context and validate privilege in the database or protected server operation. |
| --- |

# 5. Knowledge domain and concept model

## 5.1 domains

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| id | UUID | Primary key. |
| name | TEXT | Required display name. |
| slug | TEXT | Required unique canonical slug. |
| description | TEXT | Optional overview. |
| display_order | INTEGER | Non-negative navigation order. |
| status | TEXT | Active or archived; constrained. |
| created_at / updated_at | TIMESTAMPTZ | Audit timestamps. |

## 5.2 concepts

| Column | Type | Constraint / purpose |
| --- | --- | --- |
| id | UUID | Primary key. |
| slug | TEXT | Unique canonical slug. |
| parent_concept_id | UUID nullable | Self-reference to concepts.id; null for root nodes. |
| primary_domain_id | UUID | FK to domains.id. |
| published_revision_id | UUID nullable | Points to current published revision; same-concept consistency validated transactionally. |
| status | TEXT | Draft, published, archived or other approved lifecycle state. |
| created_by | UUID | FK to profiles/auth identity. |
| created_at / updated_at | TIMESTAMPTZ | Audit timestamps. |

Concept title, summary and explanation live in concept_revisions. The canonical concepts table holds stable identity and navigation metadata. This prevents edits from silently overwriting published content.

## 5.3 concept_domain_memberships

Many-to-many mapping for additional (secondary) domain memberships. Suggested fields: concept_id, domain_id, created_at, with a composite primary key. The concepts.primary_domain_id column remains the single source of truth for the primary domain; secondary membership rows must not repeat that primary domain.

## 5.4 concept_aliases

Stores acronym, abbreviation, former name and common alternative term records. Suggested fields: id, concept_id, alias, normalised_alias, alias_type and created_at. Normalised aliases should be indexed; duplicate aliases for the same concept should be prevented.

## 5.5 concept_relationships

Stores typed non-hierarchical edges such as prerequisite, related_to, implements and used_in. Suggested fields: id, source_concept_id, target_concept_id, relationship_type, description and created_at. Prevent self-edges and duplicate equivalent edges. Prerequisite cycles should be rejected by validation.

## 5.6 hierarchy invariants

1.  A concept has at most one primary parent.

2.  A concept cannot be its own parent.

3.  A parent change must reject a cycle before commit.

4.  A concept can have multiple domain memberships without duplicating its canonical identity.

5.  A published page must resolve to a revision belonging to that same concept.

6.  Archived concepts remain available to historical references but are excluded from ordinary browse/search where policy requires.

# 6. Content versioning and publication

## 6.1 concept_revisions

| Column | Type | Purpose |
| --- | --- | --- |
| id | UUID | Revision primary key. |
| concept_id | UUID | Parent concept FK. |
| revision_number | INTEGER | Sequential per concept; unique with concept_id. |
| title | TEXT | Revision title. |
| summary | TEXT | Short overview. |
| body_markdown | TEXT | Authoritative Markdown body. |
| difficulty | TEXT | Constrained difficulty value. |
| estimated_minutes | INTEGER | Non-negative estimate. |
| content_schema_version | INTEGER | Supports future content structure migrations. |
| created_by / created_at | UUID / TIMESTAMPTZ | Revision provenance. |

Revision content is immutable after creation. Any change creates a new revision. A revision can have multiple source/resource references through revision_sources.

## 6.2 workflow tables

| Table | Important fields | Purpose |
| --- | --- | --- |
| revision_workflows | id, revision_id, status, submitted_at, reviewed_by, published_at | Current workflow state for a revision. |
| revision_workflow_events | id, revision_id, actor_id, event_type, comment, created_at | Append-oriented event history for submission, approval, rejection and publication. |
| revision_sources | id, revision_id, resource_id, source_locator, citation_note | Connects content claims to supporting resources. |

## 6.3 publication transaction

1.  Lock or otherwise protect the target concept/revision workflow from concurrent publication.

2.  Verify the acting user has reviewer/administrator permission.

3.  Verify the revision belongs to the target concept and is in an approvable state.

4.  Set the concept published_revision_id to the approved revision.

5.  Record approval and publication events.

6.  Commit as one transaction; on failure leave the previous published pointer unchanged.

## 6.4 rollback

Rollback creates a new revision by copying the selected historical content. It must not delete or mutate intervening revisions. The new revision follows the normal review and publication workflow.

# 7. Resource management

| Table | Key fields | Purpose and constraints |
| --- | --- | --- |
| resources | id, canonical_url, resource_type, current_revision_id, status | Stable resource identity; canonical URL unique after normalisation where applicable. |
| resource_revisions | id, resource_id, revision_number, title, description, author, publisher, difficulty, access_type, language, estimated_minutes, publication_date | Immutable snapshots of resource metadata. |
| concept_resources | concept_id, resource_id, relevance, display_order | Many-to-many association; unique concept/resource pair. |
| resource_verifications | id, resource_id, verification_status, checked_by, checked_at, verification_notes | Historical checks; verification state is distinct from the resource metadata revision. |
| tool_catalog | id, name, slug, category, purpose, official_website, licence, platform_support, status | External tool directory record; official docs and learning resources linked through resources. |

A successful HTTP response is not sufficient to mark an educational resource as Verified. Human review should assess publisher authority, relevance, currentness and directness of the link.

# 8. Content ingestion

| Table | Key fields | Purpose |
| --- | --- | --- |
| ingestion_jobs | id, submitted_by, input_type, submitted_url, status, source_domain, result_resource_id, result_concept_id, error_code, timestamps | Tracks each import submission and its lifecycle. |
| ingestion_job_events | id, job_id, event_type, actor_id, details, created_at | Records stage transitions and failures. |
| ingestion_artifacts | id, job_id, storage_path, file_type, file_size, checksum, created_at | References private source artifacts stored outside the relational database. |

## 8.1 pipeline states

- submitted

- validating

- processing

- metadata_extracted

- duplicate_review

- awaiting_mapping

- draft_created

- awaiting_review

- approved

- rejected

- failed

- archived

## 8.2 security constraints

- Allow only HTTPS for URL submissions in the initial implementation.

- Use source-domain allowlists for server-side retrieval.

- Reject private, loopback, link-local and other prohibited address ranges after DNS resolution and after redirects.

- Validate every redirect destination; impose response byte limits and strict timeouts.

- Do not execute uploaded files or render untrusted active content.

- Store artifacts in private storage and enforce upload size/type restrictions.

- Do not allow AI or imported text to change workflow permissions or publish content.

# 9. Search projection

## 9.1 search_documents

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID | Projection row identifier. |
| entity_type | TEXT | concept, resource, tool, lab or project. |
| entity_id | UUID | ID in canonical source table; validate via indexing service because this is polymorphic. |
| published_revision_id | UUID nullable | Revision represented by this projection, where applicable. |
| title / slug | TEXT | High-weight searchable fields. |
| aliases_text | TEXT | Normalised aliases and acronyms. |
| summary / body_text | TEXT | Searchable descriptive text. |
| search_vector | TSVECTOR | Weighted vector maintained by trigger or controlled indexing operation. |
| updated_at | TIMESTAMPTZ | Projection update time. |

## 9.2 indexes

| Index | Purpose |
| --- | --- |
| GIN(search_vector) | Full-text retrieval and ranking candidate selection. |
| GIN or GiST(title gin_trgm_ops / gist_trgm_ops) | Typo-tolerant and similarity matching on titles. |
| GIN or GiST(aliases_text gin_trgm_ops / gist_trgm_ops) | Fuzzy matching on aliases. |
| B-tree(entity_type, updated_at) | Common entity filtering and recency operations. |
| B-tree on canonical foreign keys | Relationship traversal and join performance. |
| search_document_domains(search_document_id, domain_id) and reverse index | Efficient domain filter matching and projection maintenance. |

Exact-match and alias handling should be explicit in the query layer. Fuzzy matching should be a fallback for suitable query lengths, not a broad fuzzy scan of every full explanation.

## 9.3 projection maintenance

For normalised domain filtering, use a separate search_document_domains mapping table with a composite key on search_document_id and domain_id. This avoids embedding large or stale domain arrays in the search projection.

- Published concept/resource changes update the relevant projection.

- Unpublished drafts are not visible to ordinary search users.

- Archival or unpublishing removes or disables ordinary-user visibility.

- Projection rebuilds must be possible from canonical tables.

- Projection failures are observable and repairable.

# 10. Learning and personal data

| Table | Key columns | Constraints and notes |
| --- | --- | --- |
| learning_plans | id, user_id, title, start_date, end_date, status | Owned by one user; ownership enforced by RLS. |
| learning_plan_items | id, plan_id, concept_id, planned_minutes, planned_date, display_order | Unique item policy to be defined; minutes non-negative. |
| learning_targets | id, user_id, period_type, period_start, target_hours, target_completed_topics | Unique user/period type/period start; timezone-aware period calculation. |
| learning_estimates | id, user_id, concept_id, estimated_minutes, updated_at | Unique user/concept pair; user-specific estimates. |
| user_progress | user_id, concept_id, status, started_at, completed_at, updated_at | Composite user/concept key; status constrained. |
| study_sessions | id, user_id, concept_id, started_at, ended_at, duration_minutes, note | Duration non-negative; timestamps and timezone rules validated. |
| user_notes | id, user_id, concept_id, resource_id, note_content, timestamps | Private user-owned notes; require exactly one of concept_id or resource_id in the initial model. |
| bookmarks | id, user_id, entity_type, entity_id, created_at | Unique user/entity pair; polymorphic target validated by service or split mapping tables. |

## 10.1 Learning path tables

| Table | Columns | Purpose |
| --- | --- | --- |
| learning_paths | id, slug, title, description, difficulty, estimated_minutes, status | Curated learning path identity and metadata. |
| learning_path_items | id, learning_path_id, concept_id, sequence_number, is_required | Ordered concept membership; unique path/sequence pair. |

## 10.2 Progress calculations

actual_hours = SUM(study_sessions.duration_minutes) / 60
planned_hours = SUM(learning_plan_items.planned_minutes) / 60
time_progress = actual_hours / planned_hours * 100
topic_completion = completed_planned_topics / planned_topics * 100
weekly_target_progress = weekly_actual_hours / weekly_target_hours * 100

Time-based progress and topic completion are separate measures. Guard division by zero and display an undefined/not-set state instead of a fabricated percentage. Forecasts are estimates and depend on remaining estimated minutes and configured available study capacity.

# 11. Audit and administration

| Table | Suggested fields | Purpose |
| --- | --- | --- |
| audit_events | id, actor_id, action, target_type, target_id, outcome, request_id, metadata, created_at | Records role changes, publication, rollback, verification, import/export and sensitive administrative actions. |
| system_settings | key, value, updated_by, updated_at | Only non-secret configurable settings; secrets remain in provider secret stores. |

Audit records should be append-oriented. Restrict update/delete privileges and avoid logging credentials, access tokens, API keys, full private note contents or unnecessary personal data.

# 12. Referential integrity and deletion policy

| Entity relationship | Recommended delete behaviour |
| --- | --- |
| Domain to concepts | Prefer archive/soft-delete; do not cascade-delete concept history. |
| Concept to revisions | Restrict hard deletion; preserve history and source references. |
| Concept to child concepts | Prevent deletion while children exist; require explicit reparent/archive workflow. |
| Concept to resource mappings | Remove association on controlled cleanup; retain resource itself. |
| User to personal records | Follow documented account deletion/export policy; use controlled cascade or anonymisation. |
| Resource to verification history | Preserve history for audit; archive resource rather than hard-delete by default. |

| DELETION PRINCIPLE Prefer archival and explicit lifecycle transitions for knowledge and resource entities. Hard deletion is reserved for justified privacy, legal or test-data cleanup workflows. |
| --- |

# 13. Row-Level Security policy matrix

| Data category | Anonymous | Learner | Editor | Reviewer | Administrator |
| --- | --- | --- | --- | --- | --- |
| Published concepts/resources | Read | Read | Read | Read | Read |
| Unpublished drafts | No | No | Own/assigned drafts | Review scope | All authorised |
| Personal learning data | No | Own only | Own only | Own only | Own only unless support policy explicitly authorises access |
| User notes/bookmarks | No | Own only | Own only | Own only | Own only unless support policy explicitly authorises access |
| Resource verification queue | No | No | Submit/limited view | Review | Manage |
| Role assignments | No | No | No | No | Manage |
| Audit events | No | No | No | Limited review events | Manage/read |
| Private ingestion artifacts | No | Own submission where permitted | Assigned/own jobs | Review-scope access | Manage |

All policies require negative tests. The role label alone is not an enforcement mechanism; the authenticated actor and permitted target must be validated on each operation.

# 14. Performance and index strategy

- Index all frequently joined foreign-key columns where PostgreSQL does not already provide a suitable index.

- Index concepts.parent_concept_id and canonical slugs.

- Index concept_domain_memberships by domain_id and concept_id.

- Index concept_relationships by source and target IDs and relationship type.

- Use GIN for tsvector and trigram indexes only for fields used by measured search patterns.

- Paginate resources, concepts, revision history and audit views.

- Inspect EXPLAIN ANALYZE for slow recursive and search queries against representative data.

- Do not pre-optimise with closure tables or external search services before profiling.

# 15. Migration and seed-data strategy

1.  Every schema change is committed as a numbered Supabase migration.

2.  Migrations are tested against a local database before deployment.

3.  Seed files contain development-only roles, representative domains and safe sample records.

4.  Production data is never placed in source-controlled seed fixtures.

5.  Destructive changes require an explicit migration plan and rollback/recovery strategy.

6.  Dashboard changes are not considered authoritative unless captured in a migration.

## 15.1 Suggested migration sequence

| Migration group | Contents |
| --- | --- |
| 001 - Identity and access | Role tables, profile table, role helper functions and initial RLS baseline. |
| 002 - Knowledge core | Domains, concepts, memberships, aliases and relationships. |
| 003 - Content lifecycle | Concept revisions, workflow events and revision sources. |
| 004 - Resources | Resources, revisions, concept mappings, verification history and tool catalogue. |
| 005 - Ingestion | Jobs, events and artifact metadata. |
| 006 - Search | Extensions, search projection, indexes, indexing functions and refresh logic. |
| 007 - Learning | Plans, items, targets, estimates, progress, sessions, notes and bookmarks. |
| 008 - Learning paths and audit | Learning paths, items, audit events and required policies. |
| 009+ - Hardening | Policy refinements, performance indexes, test fixtures and later schema changes. |

# 16. Backup, recovery and operational controls

- Free-tier database backups must not be assumed to exist automatically.

- Schedule logical database exports and retain copies outside the primary database project.

- Document recovery-point and recovery-time expectations before public launch.

- Test restoration into an isolated project; an untested export is not a verified backup.

- Keep schema migrations and seed data in Git so schema reconstruction is repeatable.

- Monitor database size, egress, query latency and project activity to avoid unexpected service interruption.

# 17. Database acceptance criteria

| ID | Acceptance criterion |
| --- | --- |
| DB-01 | A concept can be nested at arbitrary depth and retrieved through recursive queries. |
| DB-02 | A concept can be associated with multiple domains without duplicated canonical concept records. |
| DB-03 | Parent-cycle creation is rejected. |
| DB-04 | Published content points to an immutable revision belonging to the same concept. |
| DB-05 | Rollback creates a new revision and preserves all historical revisions. |
| DB-06 | A resource can be associated with multiple concepts and has independent verification history. |
| DB-07 | Ingestion jobs preserve source provenance and stage events. |
| DB-08 | Search projections can be rebuilt from canonical data. |
| DB-09 | User learning data is inaccessible to other learners under RLS. |
| DB-10 | All production schema changes are represented by version-controlled migrations. |

# 18. References

- PostgreSQL recursive queries

- PostgreSQL constraints

- PostgreSQL indexes

- PostgreSQL full-text search

- PostgreSQL pg_trgm

- Supabase Row-Level Security

- Supabase migrations

- Supabase Storage access control
