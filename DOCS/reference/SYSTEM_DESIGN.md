CyberNexus — System Design Document

Document ID: CNX-SD-001
Version: 1.0
Date: December 2, 2026
Status: Final Design Draft — Pending Owner Approval

Approved inputs

- CyberNexus SRS v1.0

- CyberNexus Feasibility Study v1.1

- CyberNexus PRD v1.0

Current lifecycle stage: Phase 3 — System Design

1. Purpose

This document defines the technical architecture and internal design of CyberNexus.

It translates the product requirements into a system that can be implemented, tested, secured and deployed.

It defines:

- High-level system architecture.

- Application module boundaries.

- Database architecture.

- Recursive knowledge model.

- Content versioning.

- Resource management.

- Content ingestion.

- Search architecture.

- Authentication and authorisation.

- API and service contracts.

- Learning tracker data flow.

- Practical toolkit architecture.

- AI integration architecture.

- UI/UX information architecture.

- Offline architecture.

- Security architecture.

- Deployment and development environments.

- Testing strategy.

- Architectural decisions and trade-offs.

This document does not authorise implementation. Development begins only after design approval.

2. Architecture Overview

2.1 Architecture style

Recommended architecture: Modular Monolith

CyberNexus should initially be built as one frontend application with clearly separated feature modules, a shared PostgreSQL database and a limited number of backend functions.

Do not start with microservices.

Why a modular monolith?

CyberNexus is initially operated by one owner and has a limited infrastructure budget.

Microservices would introduce:

- Multiple deployments.

- Inter-service communication.

- Distributed authentication.

- More complicated monitoring.

- Data synchronisation.

- Additional operational cost.

The modular monolith provides clear internal boundaries without requiring separate deployments.

Individual modules can be extracted into services later if there is a measurable need.

2.2 High-level architecture

flowchart TB

U[User / Administrator]

CF[Cloudflare Pages]

FE[React + TypeScript + Vite]

subgraph APP[CyberNexus Application]

AUTH[Authentication Module]

KNOW[Knowledge Module]

SEARCH[Search Module]

RESOURCE[Resource Module]

INGEST[Ingestion Module]

LEARN[Learning Module]

TOOL[Toolkit Module]

AI[AI Assistant Module]

ADMIN[Administration Module]

end

subgraph SB[Supabase Platform]

SA[Supabase Auth]

PG[(PostgreSQL)]

STORAGE[Supabase Storage]

EDGE[Edge Functions]

end

EXT[External AI Providers]

LOCAL[Local Ollama]

EMAIL[SMTP Provider]

GIT[GitHub]

U --> CF

CF --> FE

FE --> APP

AUTH --> SA

KNOW --> PG

SEARCH --> PG

RESOURCE --> PG

INGEST --> EDGE

LEARN --> PG

TOOL --> FE

AI --> EDGE

ADMIN --> PG

EDGE --> PG

EDGE --> STORAGE

EDGE --> EXT

AI -. Optional local mode .-> LOCAL

SA --> EMAIL

GIT -. Deployment .-> CF

Main architectural rule

The frontend communicates with Supabase through a typed application data-access layer.

The browser must never contain privileged database credentials, service-role keys or hosted AI API keys.

Supabase Row-Level Security enforces access at the database level. Edge Functions handle operations that need protected secrets or controlled external integrations.

References:

- https://supabase.com/docs/guides/auth/architecture

- https://supabase.com/docs/guides/database/secure-data

3. System Components

3.1 Frontend application

Technology:

- React.

- TypeScript.

- Vite.

- React Router.

- Tailwind CSS.

- shadcn/ui.

- Lucide React.

- TanStack Query.

- Zod.

- React Flow.

Responsibilities:

- Rendering pages.

- Navigation.

- Forms and validation.

- Search interface.

- Knowledge exploration.

- Resource browsing.

- Learning dashboard.

- Toolkit interface.

- Authentication screens.

- Administration interface.

- Local offline caching.

The frontend must not implement database authorisation by hiding buttons. Permissions must also be checked by backend/database policies.

3.2 Application service layer

Each feature should expose services rather than allowing UI components to directly execute unrelated database operations.

Recommended services:

| Service | Responsibility |
| --- | --- |
| AuthService | Login, registration, sessions and profile |
| KnowledgeService | Concepts, hierarchy and relationships |
| ContentService | Revisions, review and publication |
| ResourceService | Resources, metadata and verification |
| SearchService | Search queries, suggestions and filtering |
| IngestionService | Import submissions and job status |
| LearningService | Plans, progress and sessions |
| ToolkitService | Browser utilities and tool directory |
| AIService | Provider-independent AI requests |
| AdminService | Administrative operations |
| AuditService | Security-sensitive event records |

3.3 Backend platform

Use Supabase for:

- PostgreSQL database.

- Authentication.

- Row-Level Security.

- File storage.

- Database functions.

- Edge Functions.

Use PostgreSQL transactions for operations that must update several related records atomically.

Use Edge Functions for external requests, protected integrations and operations that require server-side secrets.

Do not introduce a permanent Express server in the initial system.

4. Application Module Architecture

The following modules should remain logically independent.

4.1 Knowledge module

Responsibilities:

- Domain browsing.

- Recursive concept hierarchy.

- Concept pages.

- Breadcrumbs.

- Related concepts.

- Prerequisite navigation.

- Concept aliases.

- Knowledge graph data.

4.2 Content management module

Responsibilities:

- Draft creation.

- Revision creation.

- Revision comparison.

- Review requests.

- Approval and rejection.

- Publication.

- Rollback.

- Content completeness checks.

4.3 Resource management module

Responsibilities:

- Canonical resource records.

- Resource metadata.

- Concept-resource associations.

- Duplicate detection.

- Resource verification.

- Resource revisions.

- Broken-link tracking.

4.4 Ingestion module

Responsibilities:

- Submission forms.

- URL validation.

- Structured imports.

- Metadata extraction.

- Normalisation.

- Duplicate detection.

- Concept mapping.

- Draft creation.

- Review workflow.

- Import error reporting.

4.5 Search module

Responsibilities:

- Global search.

- Search ranking.

- Search suggestions.

- Alias matching.

- Fuzzy matching.

- Filtering.

- Search result grouping.

- Search performance monitoring.

4.6 Learning module

Responsibilities:

- Learning paths.

- Weekly and monthly targets.

- Topic estimates.

- Study sessions.

- Completion state.

- Personal notes.

- Bookmarks.

- Learning forecasts.

4.7 Toolkit module

Responsibilities:

- Browser-based utilities.

- External tool directory.

- Official documentation links.

- Installation guidance.

- Usage examples.

- Related concept associations.

4.8 AI module

Responsibilities:

- Provider selection.

- Model configuration.

- AI-assisted explanations.

- Retrieval of published knowledge.

- Draft generation.

- Source attribution.

- AI usage limits.

4.9 Administration module

Responsibilities:

- User and role management.

- Content moderation.

- Resource review.

- Ingestion monitoring.

- Publication controls.

- Audit logs.

- Import/export.

- System configuration.

5. Database Architecture

5.1 Database engine

PostgreSQL through Supabase.

Use UUID primary keys for application entities.

Use foreign keys to enforce relationships and prevent orphan records.

Use database constraints for important invariants rather than relying exclusively on frontend validation.

5.2 Database schemas

Recommended logical separation:

| Schema | Purpose |
| --- | --- |
| public | Application records exposed through the Supabase Data API under RLS |
| private | Internal helper functions and restricted database objects |
| storage | Supabase-managed storage objects |
| auth | Supabase-managed authentication records |

Do not place secrets or privileged helper functions inside an exposed application schema.

5.3 Identity tables

profiles

| Column | Type | Description |
| --- | --- | --- |
| id | UUID | References auth.users.id |
| display_name | TEXT | User display name |
| timezone | TEXT | IANA timezone |
| avatar_path | TEXT | Optional avatar location |
| created_at | TIMESTAMPTZ | Creation time |
| updated_at | TIMESTAMPTZ | Last update |

roles

| Column | Type | Description |
| --- | --- | --- |
| id | UUID | Primary key |
| name | TEXT | Role name |
| description | TEXT | Role purpose |

Initial role names:

- learner

- editor

- reviewer

- administrator

user_roles

| Column | Type | Description |
| --- | --- | --- |
| user_id | UUID | User |
| role_id | UUID | Assigned role |
| assigned_by | UUID | Administrator who assigned it |
| assigned_at | TIMESTAMPTZ | Assignment date |

A user may have more than one role.

The application must not trust a role supplied by the browser.

6. Knowledge Data Model

6.1 domains

Stores the top-level technology and cybersecurity domains.

| Column | Type |
| --- | --- |
| id | UUID |
| name | TEXT |
| slug | TEXT |
| description | TEXT |
| display_order | INTEGER |
| status | TEXT |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

Requirements:

- Unique domain slug.

- New domains must be addable through administration.

- Domains can be archived.

- Existing concept associations must remain valid after archival.

6.2 concepts

Stores the canonical identity of each concept.

| Column | Type |
| --- | --- |
| id | UUID |
| slug | TEXT |
| parent_concept_id | UUID, nullable |
| primary_domain_id | UUID |
| published_revision_id | UUID, nullable |
| status | TEXT |
| created_by | UUID |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

Important rules:

- Each concept has one canonical identity.

- Each concept has at most one primary parent.

- Root concepts have a null parent.

- A concept can be associated with other domains separately.

- The slug must be unique.

- Archived concepts must not disappear from historical revision records.

- A concept without a published revision must not appear in public search.

The page title and explanation come from the published revision rather than being independently overwritten on the canonical concept record.

6.3 concept_domain_memberships

Allows one concept to belong to multiple domains.

| Column | Type |
| --- | --- |
| concept_id | UUID |
| domain_id | UUID |
| membership_type | TEXT |
| created_at | TIMESTAMPTZ |

membership_type:

- primary

- secondary

Enforce at most one primary domain membership per concept.

This separation is important because a single canonical concept may have relevance across multiple disciplines.

6.4 concept_aliases

Stores alternate names, acronyms and search terms.

| Column | Type |
| --- | --- |
| id | UUID |
| concept_id | UUID |
| alias | TEXT |
| normalised_alias | TEXT |
| alias_type | TEXT |
| created_at | TIMESTAMPTZ |

Example:

| Canonical concept | Alias |
| --- | --- |
| Broken Object Level Authorization | BOLA |
| Insecure Direct Object Reference | IDOR |
| Cross-Site Scripting | XSS |
| SQL Injection | SQLi |

Aliases improve search discovery. They do not automatically mean that two concepts are identical.

6.5 concept_relationships

Stores relationships other than primary hierarchy.

| Column | Type |
| --- | --- |
| id | UUID |
| source_concept_id | UUID |
| target_concept_id | UUID |
| relationship_type | TEXT |
| description | TEXT |
| created_at | TIMESTAMPTZ |

Initial relationship types:

- prerequisite

- related_to

- implements

- used_in

- applies_to

The parent-child relationship remains in concepts.parent_concept_id to keep primary breadcrumbs unambiguous.

Prerequisite relationships should be checked for cycles.

Self-referencing relationships must be prohibited.

7. Recursive Hierarchy Design

7.1 Chosen model

Use the PostgreSQL adjacency-list model:

concepts.parent_concept_id

It provides:

- Simple concept insertion.

- Simple child queries.

- Recursive ancestor traversal.

- Recursive descendant traversal.

- Foreign-key enforcement.

- No fixed hierarchy depth.

PostgreSQL recursive CTEs support this type of hierarchical traversal.

Official documentation:
https://www.postgresql.org/docs/18/queries-with.html

7.2 Example hierarchy

Computer Science

└── Operating Systems

└── Linux

└── Linux Kernel

└── Memory Management

└── Virtual Memory

└── Paging

└── Page Tables

└── Multi-level Page Tables

└── Page Table Entries

└── Page Table Permissions

Every node is a record in concepts.

Every meaningful page has a separately managed content revision.

7.3 Parent change validation

When a concept's parent is changed:

- Confirm the parent exists.

- Confirm the concept is not its own parent.

- Traverse the proposed parent's ancestors.

- Confirm that the concept is not already among those ancestors.

- Verify permission.

- Update inside a database transaction.

- Record the administrative event.

The application must reject hierarchy cycles.

7.4 Cross-domain example

A concept can have:

- One primary parent path.

- Multiple domain memberships.

- Multiple prerequisite and related-concept relationships.

This allows CyberNexus to connect Web Security, Operating Systems, Hardware Security and Cryptography without storing the same concept more than once.

8. Content Versioning Architecture

8.1 Core tables

concept_revisions

| Column | Type |
| --- | --- |
| id | UUID |
| concept_id | UUID |
| revision_number | INTEGER |
| title | TEXT |
| summary | TEXT |
| body_markdown | TEXT |
| difficulty | TEXT |
| estimated_minutes | INTEGER |
| content_schema_version | INTEGER |
| created_by | UUID |
| created_at | TIMESTAMPTZ |

Unique constraint:

(concept_id, revision_number)

Content fields are immutable after revision creation.

revision_workflows

| Column | Type |
| --- | --- |
| id | UUID |
| revision_id | UUID |
| status | TEXT |
| submitted_at | TIMESTAMPTZ |
| reviewed_by | UUID, nullable |
| published_at | TIMESTAMPTZ, nullable |

revision_workflow_events

Stores historical state transitions.

| Column | Type |
| --- | --- |
| id | UUID |
| revision_id | UUID |
| actor_id | UUID |
| event_type | TEXT |
| comment | TEXT |
| created_at | TIMESTAMPTZ |

Example events:

- draft_created

- submitted_for_review

- approved

- rejected

- published

- rollback_requested

revision_sources

| Column | Type |
| --- | --- |
| id | UUID |
| revision_id | UUID |
| resource_id | UUID |
| source_locator | TEXT, nullable |
| citation_note | TEXT, nullable |

This links an explanation to the resources supporting it.

8.2 Revision lifecycle

flowchart TD

A[Create Draft] --> B[Edit Revision]

B --> C[Submit for Review]

C --> D{Reviewer Decision}

D -->|Reject| E[Rejected]

D -->|Request Changes| B

D -->|Approve| F[Approved]

F --> G[Publish Transaction]

G --> H[Current Published Revision]

H --> I[Previous Revision Retained]

8.3 Publication rules

- A published revision cannot be edited in place.

- New edits always create a new revision.

- A draft does not replace the current published page.

- Approval and publication must be authorised.

- Publishing updates the concept's published_revision_id.

- Publication and audit events must be recorded in one transaction.

8.4 Rollback design

Rollback does not delete revisions.

Instead:

- Select an older revision.

- Copy its content into a new revision.

- Assign the next revision number.

- Submit it for review.

- Publish after approval.

- Preserve every intervening revision.

This avoids rewriting historical information.

8.5 Concurrency control

When an editor starts a change, record the published revision from which the draft was derived.

If another revision becomes published before the draft is approved, the reviewer must be shown that the draft is based on an older revision.

Do not silently replace newer content.

9. Resource Management Architecture

9.1 Core tables

resources

Canonical identity and current metadata pointer.

| Column | Type |
| --- | --- |
| id | UUID |
| canonical_url | TEXT |
| resource_type | TEXT |
| current_revision_id | UUID, nullable |
| status | TEXT |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

resource_revisions

Stores resource metadata history.

| Column | Type |
| --- | --- |
| id | UUID |
| resource_id | UUID |
| revision_number | INTEGER |
| title | TEXT |
| description | TEXT |
| author | TEXT |
| publisher | TEXT |
| difficulty | TEXT |
| access_type | TEXT |
| language | TEXT |
| estimated_minutes | INTEGER |
| publication_date | DATE, nullable |
| created_by | UUID |
| created_at | TIMESTAMPTZ |

concept_resources

Many-to-many mapping.

| Column | Type |
| --- | --- |
| concept_id | UUID |
| resource_id | UUID |
| relevance | TEXT |
| display_order | INTEGER |

resource_verifications

| Column | Type |
| --- | --- |
| id | UUID |
| resource_id | UUID |
| verification_status | TEXT |
| checked_by | UUID |
| checked_at | TIMESTAMPTZ |
| verification_notes | TEXT |

Possible states:

- unverified

- verified

- needs_review

- broken

- archived

9.2 Duplicate detection

Check duplicates using:

- Normalised canonical URL.

- DOI or external identifier.

- Repository identity.

- Matching title.

- Fuzzy title comparison.

Potential duplicates should be presented to a curator.

Do not automatically merge two resources based only on similar titles.

9.3 Tool directory relationship

External tools should use a tool_catalog table.

Each tool can be connected to official documentation and learning resources through resource mappings.

The tool entry should also contain:

- Tool category.

- Official website.

- Purpose.

- Licence.

- Platform support.

- Installation instructions.

- Common usage examples.

- Related concepts.

10. Content Ingestion Architecture

10.1 Core tables

ingestion_jobs

| Column | Type |
| --- | --- |
| id | UUID |
| submitted_by | UUID |
| input_type | TEXT |
| submitted_url | TEXT, nullable |
| status | TEXT |
| source_domain | TEXT, nullable |
| result_resource_id | UUID, nullable |
| result_concept_id | UUID, nullable |
| error_code | TEXT, nullable |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

ingestion_job_events

Stores the job's processing history.

ingestion_artifacts

Stores references to uploaded or captured source files in private storage.

Do not store large file contents directly in application database rows.

10.2 Processing pipeline

flowchart TD

A[Submit URL or Structured Import]

B[Input Validation]

C[Source and File Safety Checks]

D[Metadata Extraction]

E[Normalisation]

F[Duplicate Detection]

G[Concept Mapping]

H[Draft Creation]

I[Human Review]

J[Publication]

A --> B --> C --> D --> E --> F --> G --> H --> I --> J

C --> X[Reject Unsafe Input]

F --> Y[Duplicate Review]

I --> Z[Reject or Request Changes]

10.3 Input support

Initial implementation:

- Manual resource entry.

- Approved URL submissions.

- JSON import.

- CSV import.

Controlled document ingestion should be enabled only after safe parsing and file processing are implemented.

PDF and other complex document processing should be a subsequent capability, not unrestricted file handling in the first implementation.

10.4 URL safety

The backend must not fetch arbitrary URLs submitted by users.

For the first implementation:

- Use an approved source-domain list.

- Restrict supported schemes to HTTPS.

- Reject IP-literal and private network destinations.

- Validate redirect destinations.

- Apply response-size and timeout limits.

- Never follow unrestricted redirects.

- Do not allow file, local or internal-service URL schemes.

Where a safe source cannot be verified, collect metadata manually rather than risking server-side request forgery.

10.5 Untrusted content

External pages and imported documents are data, not trusted instructions.

This is especially important for AI ingestion.

Imported content must not be permitted to instruct the AI system to reveal secrets, modify permissions or publish data.

AI output remains a draft.

11. Search Architecture

11.1 Search engine decision

Initial search engine:

PostgreSQL Full-Text Search + pg_trgm

No Elasticsearch, OpenSearch or Typesense in the first implementation.

11.2 Search tables

search_documents

This is a rebuildable search projection rather than a canonical content repository.

| Column | Type |
| --- | --- |
| id | UUID |
| entity_type | TEXT |
| entity_id | UUID |
| published_revision_id | UUID, nullable |
| title | TEXT |
| slug | TEXT |
| aliases_text | TEXT |
| summary | TEXT |
| body_text | TEXT |
| domain_ids | UUID[] |
| difficulty | TEXT, nullable |
| resource_type | TEXT, nullable |
| access_type | TEXT, nullable |
| search_vector | TSVECTOR |
| updated_at | TIMESTAMPTZ |

Entity types:

- concept

- resource

- tool

- lab

- project

Only content visible to the current user should be retrievable.

11.3 Search indexing

Construct weighted vectors:

| Field | Weight |
| --- | --- |
| Title and slug | A |
| Aliases | B |
| Summary | C |
| Main explanation | D |

Create:

- GIN index on search_vector.

- Trigram index on title.

- Trigram index on aliases.

- B-tree indexes on entity type and common filter columns.

- Appropriate indexes for domain associations.

11.4 Search execution

Search request flow:

- Receive and normalise the query.

- Check empty and very short input.

- Apply visibility and filter conditions.

- Run exact title and alias matching.

- Run PostgreSQL full-text search.

- Rank by relevance.

- If necessary, run fuzzy matching on titles and aliases.

- Combine and de-duplicate candidates.

- Return a stable result structure.

- Record aggregate search metrics without recording sensitive personal searches unnecessarily.

Use websearch_to_tsquery for user-friendly query parsing.

Use PostgreSQL relevance functions for ranking.

pg_trgm should help with misspellings and partial title matches, not indiscriminately compare every paragraph of every document.

Official PostgreSQL references:

- https://www.postgresql.org/docs/18/textsearch-controls.html

- https://www.postgresql.org/docs/18/textsearch-indexes.html

- https://www.postgresql.org/docs/18/pgtrgm.html

11.5 Ranking strategy

Suggested relevance order:

- Exact canonical title.

- Exact slug.

- Exact alias.

- Strong title similarity.

- Weighted full-text score.

- Summary match.

- Body match.

- Fuzzy title match.

A recency signal may be used as a tie-breaker, not as the dominant ranking factor.

11.6 Search interface abstraction

interface SearchProvider {

search(

input: SearchInput

): Promise<SearchResponse>;

suggest(

query: string

): Promise<SearchSuggestion[]>;

getSupportedFilters(): SearchFilterDefinition[];

}

The initial implementation:

PostgresSearchProvider

UI components and feature modules must not depend on PostgreSQL-specific query syntax.

11.7 Search result contract

interface SearchResult {

id: string;

entityType:

| "concept"

| "resource"

| "tool"

| "lab"

| "project";

title: string;

slug: string;

summary?: string;

breadcrumb?: string[];

snippet?: string;

difficulty?: string;

resourceType?: string;

relevance: number;

destination: string;

}

interface SearchResponse {

query: string;

results: SearchResult[];

total: number;

page: number;

hasMore: boolean;

appliedFilters: SearchFilters;

}

11.8 Search maintenance

When published concepts or resources change:

- Update the corresponding search document.

- Remove search documents for unpublished or archived content.

- Keep a record of indexing failures.

- Allow administrators to rebuild search projections.

- Test index consistency after migrations and content imports.

Search projections must be rebuildable from canonical tables.

12. Learning Tracker Architecture

12.1 Core tables

learning_plans

| Column | Type |
| --- | --- |
| id | UUID |
| user_id | UUID |
| title | TEXT |
| start_date | DATE |
| end_date | DATE, nullable |
| status | TEXT |
| created_at | TIMESTAMPTZ |

learning_plan_items

| Column | Type |
| --- | --- |
| id | UUID |
| plan_id | UUID |
| concept_id | UUID |
| planned_minutes | INTEGER |
| planned_date | DATE, nullable |
| display_order | INTEGER |

learning_targets

| Column | Type |
| --- | --- |
| id | UUID |
| user_id | UUID |
| period_type | TEXT |
| period_start | DATE |
| target_hours | NUMERIC |
| target_completed_topics | INTEGER |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

period_type:

- weekly

- monthly

Unique constraint:

(user_id, period_type, period_start)

learning_estimates

| Column | Type |
| --- | --- |
| id | UUID |
| user_id | UUID |
| concept_id | UUID |
| estimated_minutes | INTEGER |
| updated_at | TIMESTAMPTZ |

user_progress

| Column | Type |
| --- | --- |
| user_id | UUID |
| concept_id | UUID |
| status | TEXT |
| started_at | TIMESTAMPTZ, nullable |
| completed_at | TIMESTAMPTZ, nullable |
| updated_at | TIMESTAMPTZ |

study_sessions

| Column | Type |
| --- | --- |
| id | UUID |
| user_id | UUID |
| concept_id | UUID |
| started_at | TIMESTAMPTZ |
| ended_at | TIMESTAMPTZ |
| duration_minutes | INTEGER |
| note | TEXT, nullable |
| created_at | TIMESTAMPTZ |

user_notes

- id

- user_id

- concept_id, nullable

- resource_id, nullable

- note_content

- created_at

- updated_at

bookmarks

- id

- user_id

- entity_type

- entity_id

- created_at

Use a uniqueness constraint so the same user cannot create duplicate bookmarks for the same entity.

12.2 Learning calculations

Actual study time

Sum the durations of recorded study sessions within the selected period.

Actual Hours =

SUM(study_session.duration_minutes) / 60

Planned study time

Planned Hours =

SUM(learning_plan_item.planned_minutes) / 60

Time-based plan progress

Time Progress =

Actual Hours / Planned Hours × 100

Weekly target progress

Weekly Target Progress =

Weekly Actual Hours / Weekly Target Hours × 100

Topic completion

Topic Completion =

Completed Planned Topics / Planned Topics × 100

Topic target achievement

Topic Target Achievement =

Completed Planned Topics / Weekly or Monthly Target Topics × 100

Keep these measures separate. A learner can spend the target hours without completing the expected number of topics, or complete topics more quickly than estimated.

12.3 Forecasting

Forecast inputs:

- Remaining estimated learning time.

- Weekly or monthly study-hour target.

- Planned concept order.

- Paused concepts.

- Prerequisite constraints.

Basic formula:

Estimated Remaining Weeks =

Remaining Estimated Hours / Available Weekly Hours

The projected completion date is derived from the current date and available learning capacity.

If there is no defined study target or available-hours estimate, show that a reliable forecast cannot yet be calculated.

Forecasts must always be labelled estimates.

12.4 Timezone handling

- Store event timestamps in UTC.

- Store the user's IANA timezone in their profile.

- Calculate weekly and monthly boundaries using the user's timezone.

- Do not use the server timezone to determine personal reporting periods.

13. Authentication and Authorisation Architecture

13.1 Authentication

Use Supabase Auth with email/password.

Expected flow:

sequenceDiagram

participant U as User

participant FE as Frontend

participant AUTH as Supabase Auth

participant DB as PostgreSQL

U->>FE: Submit email and password

FE->>AUTH: Sign in request

AUTH->>DB: Validate credentials

DB-->>AUTH: Authentication result

AUTH-->>FE: Session and access token

FE-->>U: Authenticated application

Email verification must be enabled before public signup.

Supabase supports password-based authentication. Signup confirmation and password recovery depend on email delivery configuration.

References:

- https://supabase.com/docs/guides/auth/passwords

- https://supabase.com/docs/guides/auth/auth-email-templates

13.2 Role permissions

| Capability | Learner | Editor | Reviewer | Administrator |
| --- | --- | --- | --- | --- |
| Read published content | Yes | Yes | Yes | Yes |
| Search public content | Yes | Yes | Yes | Yes |
| Create personal notes | Yes | Yes | Yes | Yes |
| Track personal progress | Yes | Yes | Yes | Yes |
| Create concept drafts | No | Yes | Yes | Yes |
| Edit drafts | No | Yes | Yes | Yes |
| Submit revisions | No | Yes | Yes | Yes |
| Approve revisions | No | No | Yes | Yes |
| Publish revisions | No | No | Yes | Yes |
| Manage users and roles | No | No | No | Yes |
| View security audit logs | No | No | Limited | Yes |
| Configure platform | No | No | No | Yes |

Permissions must be enforced on the database or server side.

13.3 Row-Level Security

RLS should implement these access boundaries:

Public knowledge

Anonymous and authenticated users may read published concepts, published revisions and approved public resources.

Private user data

A user may access only their own:

- Learning plans.

- Study sessions.

- Progress records.

- Estimates.

- Notes.

- Bookmarks.

Draft content

Editors and reviewers may access the appropriate draft records.

Administrative records

Only the authorised roles can access review queues, ingestion operations, user-role administration and audit logs.

Storage

Private uploaded files must use private buckets and access policies.

Do not expose private files through a public URL.

Supabase Storage supports Row-Level Security policies on file operations:
https://supabase.com/docs/guides/storage/security/access-control

13.4 Privileged database functions

Avoid SECURITY DEFINER functions unless they are justified.

Where used:

- Place them in the private schema.

- Pin search_path.

- Schema-qualify database objects.

- Restrict execution permissions.

- Review every privileged operation.

- Test access for non-admin and admin users.

Supabase specifically documents the security implications of SECURITY DEFINER functions and warns against unsafe search paths:
https://supabase.com/docs/guides/database/postgres/row-level-security

Never ship a service-role or secret key in the frontend.

14. API and Service Contracts

14.1 API design principle

The application should expose stable service interfaces instead of coupling UI components to database tables.

Use:

- Supabase Data API for permission-scoped reads and simple writes.

- PostgreSQL functions/RPCs for atomic database operations.

- Edge Functions for protected external integrations.

14.2 Knowledge API

| Operation | Input | Output |
| --- | --- | --- |
| getDomains | filters | Domain list |
| getConceptTree | domain ID, parent ID | Hierarchical concepts |
| getConceptBySlug | slug | Published concept page |
| getBreadcrumb | concept ID | Parent path |
| getConceptRelationships | concept ID | Related concepts |
| getPrerequisites | concept ID | Prerequisite concepts |
| getConceptResources | concept ID | Resource list |

14.3 Content API

| Operation | Input | Output |
| --- | --- | --- |
| createConcept | concept data | Concept ID |
| createRevision | concept ID, content | Revision ID |
| submitRevision | revision ID | Workflow result |
| reviewRevision | revision ID, decision | Review result |
| publishRevision | revision ID | Publication result |
| compareRevisions | two revision IDs | Difference data |
| restoreRevision | historical revision ID | New draft revision |

These operations must validate authorisation at the backend/database boundary.

14.4 Resource API

- createResource

- updateResource

- getResource

- searchResources

- associateResource

- removeResourceAssociation

- verifyResource

- getResourceHistory

- findDuplicateResources

14.5 Search API

Search input

interface SearchInput {

query: string;

entityTypes?: string[];

domainIds?: string[];

difficulty?: string[];

resourceTypes?: string[];

accessTypes?: string[];

page?: number;

pageSize?: number;

}

Search outputs

Use the stable SearchResponse defined in the search architecture.

Search implementation must be replaceable without changing the UI contract.

14.6 Ingestion API

- submitIngestionJob

- getIngestionJob

- getIngestionJobEvents

- validateImport

- findIngestionDuplicates

- createIngestionDraft

- rejectIngestionJob

The ingestion service must not provide unrestricted server-side URL fetching.

14.7 Learning API

- createLearningPlan

- addLearningPlanItem

- updateLearningEstimate

- setLearningTarget

- recordStudySession

- updateTopicProgress

- getLearningDashboard

- getLearningHistory

- getCompletionForecast

Every personal operation must be scoped to the authenticated user.

14.8 AI API

An AI request should include:

- Task type.

- User request.

- Selected provider.

- Relevant published concept IDs.

- Optional source context.

- Output format.

Responses should contain:

- Generated content.

- Provider and model metadata.

- Source concept references.

- Usage metadata where available.

- Error information where relevant.

AI API keys remain on the backend or in local Ollama configuration.

15. AI Integration Architecture

15.1 Provider abstraction

interface AIProvider {

generate(

request: AIRequest

): Promise<AIResponse>;

getCapabilities(): AIModelCapabilities[];

healthCheck(): Promise<AIProviderHealth>;

}

Provider adapters:

- OllamaProvider.

- GeminiProvider.

- GroqProvider.

- OpenRouterProvider.

Provider selection should be configurable.

15.2 AI request flow

flowchart TD

A[User Request]

B[AI Service]

C[Retrieve Published Knowledge]

D[Build Context]

E[Select Provider]

F[Generate Response]

G[Validate Output]

H[Attach Source References]

I[Return Response]

A --> B --> C --> D --> E --> F --> G --> H --> I

For generated knowledge content, the final output must be stored as a draft revision.

15.3 AI failure handling

If all providers fail:

- Display a clear error.

- Preserve the user's input.

- Do not mark the task completed.

- Keep ordinary knowledge browsing and search operational.

16. Practical Toolkit Architecture

16.1 Execution classification

Each toolkit entry must have an execution type.

| Type | Meaning |
| --- | --- |
| Browser Utility | Executes locally in the browser |
| Backend Utility | Uses a controlled backend function |
| External Tool | User opens an external tool |
| Local Lab | Requires the user's own environment |

16.2 Browser utility interface

Each utility should have:

- Title.

- Description.

- Category.

- Input schema.

- Validation.

- Output format.

- Explanation.

- Related concepts.

- Example usage.

16.3 Execution restrictions

The platform will not:

- Execute arbitrary shell commands supplied by users.

- Run unrestricted scans against public IP addresses.

- Act as an anonymous vulnerability-scanning proxy.

- Run uploaded binaries.

- Execute untrusted source code on the public application server.

Local tools and authorised lab environments remain the intended execution location for system-level security software.

17. User Interface and Navigation Design

17.1 Main navigation

Recommended primary navigation:

- Dashboard.

- Explore.

- Search.

- Learning Paths.

- Resources.

- Toolkit.

- My Learning.

- AI Assistant.

- Administration.

Navigation should adapt to the user's role.

17.2 Route structure

Public routes

/

/explore

/domains/:domainSlug

/concepts/:conceptSlug

/search

/resources

/resources/:resourceId

/tools

/tools/:toolSlug

/learning-paths

/learning-paths/:pathSlug

Authentication routes

/auth/login

/auth/register

/auth/forgot-password

/auth/reset-password

Personal workspace

/app/dashboard

/app/my-learning

/app/learning-plans

/app/learning-paths

/app/notes

/app/bookmarks

/app/settings

Administration

/admin/overview

/admin/concepts

/admin/resources

/admin/revisions

/admin/reviews

/admin/ingestion

/admin/import-export

/admin/users

/admin/audit

/admin/settings

17.3 Concept page layout

Recommended structure:

------------------------------------------------

Breadcrumbs

------------------------------------------------

Concept Title

Short Description

Difficulty | Estimated Time | Status

------------------------------------------------

Main Explanation        | On This Page

| Prerequisites

| Related Topics

------------------------------------------------

Technical Details

Examples

Architecture / Diagrams

Practical Exercises

------------------------------------------------

Learning Resources

Related Tools

------------------------------------------------

Personal Progress

Notes | Bookmark | Study Session

------------------------------------------------

The right-side navigation should become a compact collapsible panel on smaller screens.

17.4 Search page layout

------------------------------------------------

Global Search

------------------------------------------------

Filters          Search Results

Result Type

Title

Relevant Snippet

Domain Path

Metadata

------------------------------------------------

Pagination

------------------------------------------------

Filters should remain accessible without overwhelming the mobile interface.

17.5 Administration interface

The administration area should separate content operations into:

- Concepts.

- Revisions.

- Resource library.

- Verification queue.

- Ingestion jobs.

- Publication reviews.

- User permissions.

- Audit logs.

Content reviewers should be able to view revision differences without navigating away from the review workflow.

18. Offline Architecture

18.1 PWA components

- Web app manifest.

- Service worker.

- IndexedDB.

- Static asset cache.

- Selected page cache.

- Offline state indicator.

18.2 Caching policy

| Content | Offline treatment |
| --- | --- |
| App shell | Cache |
| Icons and styles | Cache |
| User-selected published pages | Cache |
| User bookmarks | Optional local cache |
| Draft content | Do not cache by default |
| Admin data | Do not cache |
| Authentication secrets | Do not cache as application data |
| Private ingestion documents | Do not cache |

18.3 Offline synchronisation

For offline changes:

- Store an operation in a local outbox.

- Attach an idempotency key.

- Synchronise when online.

- Validate permissions and current server version.

- Apply if no conflict exists.

- Store a conflict record if the underlying version changed.

- Require explicit resolution where necessary.

The first offline release should prioritise read-only knowledge access.

19. Security Architecture

19.1 Security principles

- Least privilege.

- Secure defaults.

- Database-enforced authorisation.

- Input validation.

- Safe content rendering.

- Secret isolation.

- Auditability.

- Restricted execution.

- Controlled ingestion.

19.2 Security boundaries

flowchart LR

subgraph TRUSTED[User Browser]

UI[Frontend]

LOCAL[Local Utilities]

end

subgraph CONTROLLED[Supabase Boundary]

AUTH[Authentication]

RLS[Database RLS]

DB[(Application Data)]

FN[Edge Functions]

PRIVATE[Private Storage]

end

subgraph EXTERNAL[Untrusted External Sources]

AI[External AI]

URL[External Web Resources]

FILES[Uploaded Files]

end

UI --> AUTH

UI --> RLS

RLS --> DB

UI --> LOCAL

UI --> FN

FN --> PRIVATE

FN --> AI

FN --> URL

FILES --> FN

19.3 Threat model

| Threat | Example | Required control |
| --- | --- | --- |
| Broken access control | Learner changes another user's record | RLS and ownership checks |
| Privilege escalation | User assigns administrator role | Protected role-management operations |
| XSS | Malicious Markdown content | Sanitisation and CSP |
| SQL injection | Unsafe dynamic query construction | Parameterised queries and validated inputs |
| SSRF | Ingestion fetches internal server address | Allowlisted domains and redirect/IP validation |
| Malicious upload | Dangerous document or oversized file | File restrictions and isolated processing |
| Secret exposure | AI API key bundled into JavaScript | Server-side secret management |
| Insecure publishing | Draft becomes public | Authorised approval and publication transaction |
| Prompt injection | Imported page tells AI to reveal secrets | Treat source content as untrusted data |
| Audit tampering | Administrator removes event history | Restricted append-only audit workflow |

19.4 Security baseline

Use OWASP ASVS 5.0.0 as a security verification reference.

Use NIST SSDF principles for secure development practices.

Security tests should cover:

- Authentication.

- Authorisation.

- Session handling.

- RLS.

- Content rendering.

- Imports.

- Storage.

- API request validation.

- Dependency security.

- Audit events.

References:

- https://asvs.owasp.org/

- https://csrc.nist.gov/pubs/sp/800/218/final

- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html

- https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html

- https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html

20. Repository and Code Organisation

Use one repository initially.

Recommended structure:

cybernexus/

│

├── public/

│   ├── icons/

│   ├── manifest.webmanifest

│   └── assets/

│

├── src/

│   ├── app/

│   │   ├── router/

│   │   ├── providers/

│   │   ├── layouts/

│   │   └── config/

│   │

│   ├── modules/

│   │   ├── auth/

│   │   ├── knowledge/

│   │   ├── content/

│   │   ├── resources/

│   │   ├── ingestion/

│   │   ├── search/

│   │   ├── learning/

│   │   ├── toolkit/

│   │   ├── ai/

│   │   └── admin/

│   │

│   ├── shared/

│   │   ├── components/

│   │   ├── hooks/

│   │   ├── types/

│   │   ├── schemas/

│   │   ├── utilities/

│   │   └── services/

│   │

│   └── styles/

│

├── supabase/

│   ├── migrations/

│   ├── functions/

│   │   ├── ai-assist/

│   │   ├── ingestion-submit/

│   │   └── resource-check/

│   ├── tests/

│   └── seed.sql

│

├── docs/

│   ├── architecture/

│   ├── api/

│   ├── database/

│   ├── security/

│   └── decisions/

│

├── tests/

│   ├── unit/

│   ├── integration/

│   └── e2e/

│

├── .env.example

├── .gitignore

├── package.json

├── tsconfig.json

├── vite.config.ts

└── README.md

20.1 Code organisation rules

- Each feature owns its components and service functions.

- Shared UI components belong in shared/components.

- Shared domain types belong in shared/types.

- Validation schemas belong in shared/schemas.

- Database access belongs in repository/service modules.

- UI components should not directly contain complex database workflows.

- Keep generated Supabase types separate from manually maintained domain types.

- Keep all database schema changes in migrations.

21. Deployment Architecture

21.1 Environments

Use three logical environments.

Local development

- Vite frontend.

- Supabase CLI local environment.

- Local PostgreSQL and Supabase services where Docker is available.

- Local AI through Ollama if needed.

Preview

- Cloudflare Pages preview build.

- Isolated test configuration.

- Test data only.

- No access to production database credentials.

Production

- Cloudflare Pages production deployment.

- Dedicated Supabase project.

- Production environment variables.

- Production authentication and SMTP configuration.

A preview deployment must never silently connect to the production database.

If separate hosted Supabase preview projects are not affordable, use local database testing until a safe staging environment is available.

21.2 CI/CD workflow

flowchart TD

A[Developer Feature Branch]

B[Pull Request]

C[Lint and Type Check]

D[Unit Tests]

E[Database Migration Tests]

F[RLS Tests]

G[Playwright Tests]

H[Review and Approval]

I[Merge to Main]

J[Production Deployment]

A --> B --> C --> D --> E --> F --> G --> H --> I --> J

21.3 Database migration policy

All database schema changes must be version-controlled.

Use Supabase migration files.

Never make an undocumented production schema modification through the dashboard.

The development process should be:

- Create migration locally.

- Apply it to the local database.

- Run integration and RLS tests.

- Commit migration with the code change.

- Review.

- Apply to the selected deployment environment.

Supabase documents migration-based development and warns that direct remote dashboard changes can desynchronise migration history.

Reference:
https://supabase.com/docs/guides/deployment/database-migrations

21.4 Rollback

Application code rollback and content rollback are separate operations.

- Application rollback: redeploy a previous working frontend deployment.

- Database rollback: execute a tested corrective migration or restore an appropriate backup.

- Content rollback: create a new revision from historical content.

- Resource rollback: create a new resource metadata revision.

Do not automatically reverse destructive database migrations in production.

22. Testing Architecture

22.1 Unit testing

Test:

- Domain validation.

- Search query normalisation.

- Relevance combination.

- Progress calculations.

- Completion forecasting.

- URL validation.

- Import validation.

- Resource normalisation.

- Permission helper logic.

Suggested tool: Vitest.

22.2 Component testing

Test:

- Concept page rendering.

- Search results.

- Filters.

- Navigation.

- Learning dashboard.

- Revision comparison.

- Ingestion status views.

- Form validation.

Suggested tools:

- React Testing Library.

- Vitest.

22.3 Database integration testing

Test:

- Concept hierarchy.

- Parent-cycle rejection.

- Cross-domain membership.

- Content revision constraints.

- Publication transaction.

- Resource association.

- Duplicate detection.

- Learning record ownership.

- RLS.

- Role permissions.

22.4 Search testing

Create a representative test dataset.

Minimum initial benchmark:

- 10,000 concept and resource search documents.

- Exact titles.

- Acronyms.

- Alternative names.

- Misspellings.

- Long explanations.

- Different difficulty and resource filters.

Test:

- Exact result ranking.

- Typo-tolerant retrieval.

- Search latency.

- Filter combinations.

- Published/unpublished access boundaries.

- Search index rebuilding.

22.5 End-to-end testing

Suggested tool: Playwright.

Important user journeys:

- Register and authenticate.

- Browse a domain.

- Navigate a deeply nested concept.

- Search by acronym.

- Find a misspelled concept.

- Open a learning resource.

- Create a personal learning plan.

- Record a study session.

- Update a concept revision.

- Submit for review.

- Approve and publish.

- Submit a resource for ingestion.

- Verify access restrictions.

23. Performance and Scalability Design

The initial architecture must remain simple but must avoid decisions that block later scaling.

23.1 Database

- Index common foreign keys.

- Index concept parent IDs.

- Index domain memberships.

- Use GIN for full-text search.

- Use trigram indexes for appropriate text fields.

- Analyse slow queries.

- Avoid recursive queries in unbounded list views.

- Use pagination.

- Keep file content outside relational rows.

- Use connection pooling appropriately.

23.2 Frontend

- Code-split administrative and toolkit sections.

- Lazy-load large knowledge graph components.

- Cache public read-only pages.

- Avoid large client-side data transfers.

- Keep concept trees paginated or incrementally expandable.

- Virtualise exceptionally large lists when necessary.

23.3 Search

- Use a rebuildable search projection.

- Index only fields needed for retrieval.

- Keep the ranking logic independent of the database SDK.

- Profile search latency and result quality.

- Introduce semantic search only after measuring actual demand.

23.4 Future scaling path

Initial:

Cloudflare Pages + Supabase

Next:

Dedicated background worker

Improved caching and backup strategy

Later:

Dedicated search infrastructure if justified

Dedicated AI retrieval service if justified

Additional processing infrastructure if justified

Future:

Separate services only where independent scaling or security requires them

24. Architectural Decision Records

| ADR | Decision | Rationale |
| --- | --- | --- |
| ADR-001 | Modular monolith | Avoid early microservice complexity |
| ADR-002 | React + TypeScript + Vite | Responsive application and static hosting |
| ADR-003 | Cloudflare Pages | Suitable static frontend hosting |
| ADR-004 | Supabase PostgreSQL | Relational data, Auth, RLS and Storage |
| ADR-005 | Adjacency list for canonical hierarchy | Recursive and straightforward |
| ADR-006 | Separate domain membership | Reuse concepts across domains without duplicate pages |
| ADR-007 | Immutable content revisions | Traceability and rollback |
| ADR-008 | Dedicated resource repository | Resources can be reused and verified independently |
| ADR-009 | Staged ingestion | Quality and security control |
| ADR-010 | PostgreSQL FTS + pg_trgm | Avoid separate search infrastructure |
| ADR-011 | SearchProvider abstraction | Future replacement without UI rewrite |
| ADR-012 | RLS and role checks | Database-enforced authorisation |
| ADR-013 | AIProvider abstraction | Model/provider independence |
| ADR-014 | No unrestricted server-side tool execution | Prevent abuse and security exposure |
| ADR-015 | Selective PWA caching | Useful offline access without caching everything |
| ADR-016 | Migration-driven database changes | Reproducible environments and schema history |

25. Open Design Decisions

These questions must be settled before implementation.

| ID | Design question | Recommended choice |
| --- | --- | --- |
| DD-01 | Markdown or rich-text editor? | Markdown-first with safe rendering |
| DD-02 | Public knowledge access? | Published knowledge publicly readable; personal workspace requires authentication |
| DD-03 | Content hierarchy? | One primary parent, multiple domain memberships |
| DD-04 | Search strategy? | PostgreSQL FTS + pg_trgm |
| DD-05 | Resource verification? | Verification history separate from resource revisions |
| DD-06 | File ingestion? | JSON/CSV first; complex document extraction later |
| DD-07 | AI content publishing? | Human approval required |
| DD-08 | Search projection updates? | Database transaction for normal publication; rebuild process for recovery |
| DD-09 | Offline editing? | Read-only saved knowledge first |
| DD-10 | Reviewer separation? | Reviewer role separate from editor; owner override only for controlled personal deployment |

26. Phase 3 Deliverables Checklist

| Deliverable | Status |
| --- | --- |
| High-level architecture | Defined |
| Architecture style | Defined |
| Application module architecture | Defined |
| Recursive knowledge model | Defined |
| Database entity design | Defined |
| Content versioning model | Defined |
| Resource management model | Defined |
| Ingestion pipeline | Defined |
| Search architecture | Defined |
| Authentication and RBAC | Defined |
| RLS boundaries | Defined |
| API/service contracts | Defined |
| Learning tracker calculations | Defined |
| Toolkit execution boundaries | Defined |
| AI integration architecture | Defined |
| UI navigation structure | Defined |
| Offline design | Defined |
| Security architecture | Defined |
| Repository structure | Proposed |
| Deployment architecture | Defined |
| Testing architecture | Defined |
| Architectural decisions | Recorded |
