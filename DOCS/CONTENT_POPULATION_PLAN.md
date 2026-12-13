# CyberNexus — Initial Knowledge and Resource Population Strategy

**Document Status:** Proposed Architecture & Population Plan (Task 1 Deliverable)  
**SDLC Phase:** Phase 4 — Development  
**Proposed Milestone & Coding Phase:** Roadmap **M12** · **Phase 13 (Coding Subphase 4.12)** — *Initial Knowledge and Resource Population*  
**Date:** December 13, 2026  
**Baseline Audited:** Phases 4.1–4.6, Phase 8, Phase 9, Phase 11, and Phase 12 (`20261203000100` – `20261205000100` migrations, `supabase/seed.sql`, `src/modules/*`, `docs/*`)

---

## Executive Summary

CyberNexus currently possesses a production-hardened relational schema, editorial revision governance, resource deduplication/verification workflows, PostgreSQL full-text + trigram search, a personal learning workspace, practical toolkit, offline PWA layer, and 272 passing pgTAP assertions. However, `supabase/seed.sql` seeds only the two active RBAC roles (`learner`, `administrator`), while migration `20261203000200_knowledge_core_governance.sql` and `20261203000300_resource_management.sql` seed only structural taxonomy lookup rows (30 `domains` and 15 `resource_categories`). **Zero concepts, revisions, relationships, or resources exist in a clean database reset.**

This document defines the strategy for populating CyberNexus with an authoritative, verified, recursively expandable cybersecurity and technology knowledge catalogue without violating existing governance triggers, RLS policies, or search invariants, and without manual entry through the admin UI.

**Key Architectural Recommendations:**
1. **Reuse all 30 existing SRS `domains` cleanly** without adding duplicate or redundant domains; map reference aliases (`Computer Networks`, `Web Application Security`, `API Security`, `DevSecOps`, `Privacy Engineering`, etc.) through top-level root concepts, cross-domain memberships, and concept aliases (`DD-16`).
2. **Adopt a hybrid Version-Controlled JSON Dataset + Zod Offline Validator + Idempotent Authenticated Admin Importer CLI (`data/knowledge/v1/` + `scripts/`)** rather than a raw SQL monolith or browser CSV/JSON batch uploads (which are capped at 250 items / 2 MiB and omit `concept_relationships`, resource dates, and rich `concept_resources` association metadata).
3. **Respect every governance trigger:** Concept revisions must enter in `'draft'`, transition via `transition_revision_status` (`draft -> under_review -> verified`), and publish strictly via `publish_concept_revision`. Resources must enter `'unverified'` and reach `'verified'` strictly via `verify_resource` backed by real pre-flight verification evidence.
4. **Remediate verified frontend scaling limits before full bulk population:** Remove non-paginated PostgREST `max_rows = 1000` ceilings in `listAllConcepts()`, `listAllResources`, and unchunked `.in("id", ...)` lookups in `listConceptsForDomain()`, and default deep subtrees in `ConceptTree` cleanly to collapsed.
5. **Deliver incrementally** across three sub-milestones (**M12.1 Pilot & Tooling** -> **M12.2 Core Systems & Security** -> **M12.3 Specialized Domains & Full Scale**).

---

## 1. Existing Database Schema Assessment

Audited directly from `supabase/seed.sql`, `supabase/config.jsonc`, and migrations `20261203000100` through `20261205000100`:

### 1.1 Tables & Lookup Catalogs Already Pre-Populated

| Table / Source | Current Pre-Seeded State | Notes & Constraints |
| --- | --- | --- |
| `public.roles` (`supabase/seed.sql`) | **2 rows** (`learner`, `administrator`) | Idempotent `ON CONFLICT (key) DO NOTHING`. Zero users, concepts, or resources seeded here. |
| `public.domains` (`20261203000200`) | **30 rows** (`status = 'published'`, `display_order` `1..30`) | `name` (2–120 chars), `slug` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique), `description`, `icon`, `created_by`/`updated_by` nullable. |
| `public.resource_categories` (`20261203000300`) | **15 rows** (`is_active = TRUE`, `display_order` `1..15`) | `official_documentation`, `book`, `research_paper`, `online_course`, `video_lecture`, `article_blog`, `tutorial`, `interactive_lab`, `repository`, `tool_reference`, `standard_specification`, `rfc_document`, `cve_reference`, `security_advisory`, `other`. |
| Knowledge & Resource Content | **0 rows** across `concepts`, `concept_revisions`, `concept_aliases`, `concept_relationships`, `resources`, `resource_revisions`, `resource_verifications`, `concept_resources`, `search_documents` | Clean slate requiring structured, governance-compliant population. |

### 1.2 Mandatory Database Invariants & Governance Triggers

1. **Concept Publication Constraint (`concepts`):**
   - `concepts_published_requires_revision`: A row in `public.concepts` cannot hold `status = 'published'` while `published_revision_id IS NULL`.
   - `published_revision_id` has a deferrable composite FK `(published_revision_id, id) -> concept_revisions(id, concept_id)`.
   - `concepts.primary_domain_id` is `NOT NULL` and automatically synchronizes `(concept_id, primary_domain_id, 'primary')` inside `public.concept_domain_memberships` via the `sync_concept_primary_domain` trigger.
   - `concepts_no_self_parent` + `prevent_concept_hierarchy_cycle` trigger enforce a strict structural DAG on `parent_concept_id`. **Parents must always exist before children during insertion.**
2. **Immutable Concept Revisions (`concept_revisions` + `revision_workflow_events`):**
   - Trigger `enforce_revision_governance` **forces every new `concept_revisions` INSERT to start with `status = 'draft'`**. Direct SQL `INSERT` of published revisions is rejected at the database boundary.
   - `transition_revision_status(p_revision_id, p_target_status, p_comment)` handles `draft -> under_review -> verified` (requiring an authenticated caller with `administrator` role).
   - Only `publish_concept_revision(p_revision_id)` transitions `verified -> published`, marks prior published revisions `'archived'`, updates `concepts.published_revision_id`, copies `difficulty`/`estimated_minutes` onto `concepts`, sets `concepts.status = 'published'`, and records append-only `revision_workflow_events` + `audit_events`.
3. **Structured Revision Payload Parity (`src/modules/content/schemas/content.schemas.ts`):**
   - `sections`: JSONB array of `{ id: string, heading: string (1..160), bodyMarkdown: string (<=50,000), order: int >= 0 }`.
   - `learning_objectives`: JSONB array of non-empty strings (`1..300` chars).
   - `examples`: JSONB array of `{ title: string (1..160), description: string (<=5,000), code: string (<=20,000), language: string (<=40) }`.
4. **Alias & Relationship Constraints:**
   - `concept_aliases`: `alias` (1–120 chars), generated column `normalized_alias = lower(btrim(alias))`, `alias_type IN ('acronym', 'abbreviation', 'synonym', 'former_name', 'common_term')`, `UNIQUE (concept_id, normalized_alias)`.
   - `concept_relationships`: `relationship_type IN ('prerequisite', 'related_to', 'parent_context', 'part_of', 'implements', 'depends_on', 'alternative_to', 'extends')`, `no_self_edge`, `UNIQUE (source_concept_id, target_concept_id, relationship_type)`. Cycle prevention trigger blocks cycles across `'prerequisite'` and `'depends_on'`.
5. **Resource Lifecycle & SSRF Invariants (`resources`, `resource_revisions`, `resource_verifications`):**
   - Trigger `enforce_resource_invariants` blocks unsafe URLs (`private.is_safe_external_url`, hardened in Phase 12 `20261205000100`), computes `canonical_url` (removing `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`, default ports, and non-root trailing slashes), extracts unique partial indexes `normalized_doi`, `normalized_isbn`, `normalized_repo_key`, and **always forces new `INSERT`s to `status = 'unverified'`**.
   - Only `public.verify_resource(p_resource_id, p_target_status => 'verified', p_verification_method, p_verification_notes, p_http_status, p_next_review_at)` transitions a resource to `'verified'` and appends an immutable `resource_verifications` row (with non-empty `verification_notes` enforced).
   - `concept_resources`: PK `(concept_id, resource_id)` with `association_type IN ('primary_reference', 'supplemental', 'deep_dive', 'hands_on_lab', 'specification', 'tutorial')`, optional `relevance_description` (<=1000 chars), and `display_order` (>=0).
6. **Difficulty Enum Mismatch Discovered (`concepts` vs. `resources`):**
   - `concepts.difficulty` / `concept_revisions.difficulty`: `'beginner' | 'intermediate' | 'advanced' | 'research' | NULL`.
   - `resources.difficulty` / `resource_revisions.difficulty`: `'beginner' | 'intermediate' | 'advanced' | 'expert' | NULL`.
   - Dataset validation schemas must validate concept and resource difficulties independently so `'research'` never leaks into resources and `'expert'` never leaks into concepts (`DD-11`).
7. **Unified Search Synchronization & Config Limits (`20261204000100`, `supabase/config.jsonc`):**
   - Synchronous triggers maintain `public.search_documents` + `public.search_document_domains` automatically on publication, alias updates, membership edits, and resource verification; `public.rebuild_search_documents()` can perform full projection recovery.
   - `supabase/config.jsonc` sets `api.max_rows = 1000`, which caps any non-paginated PostgREST table query at 1,000 rows.
8. **Actor Attribution & `auth.uid()` Requirement:**
   - Governance RPCs (`transition_revision_status`, `publish_concept_revision`, `create_resource`, `verify_resource`, `rebuild_search_documents`) enforce `v_uid IS NOT NULL AND private.current_user_has_role('administrator')`. Consequently, running raw SQL inserts under `postgres` (`auth.uid() IS NULL`) either fails RPC guards or bypasses audit provenance unless executed via an authenticated administrative actor session or an explicitly audited curator bootstrap mechanism.

---

## 2. Existing Domain Taxonomy Assessment

All 30 rows currently seeded in `public.domains` (`20261203000200_knowledge_core_governance.sql`) were cross-checked against the 30 reference domains in the Task 1 evaluation list.

### 2.1 Direct & Consolidated Mappings

| Reference Domain | Existing Seeded Domain (`slug` / `display_order`) | Coverage Assessment |
| --- | --- | --- |
| Computer Science Fundamentals | `computer-science-fundamentals` (#1) | Direct 1:1 match. |
| Operating Systems | `operating-systems-internals` (#3) | Direct equivalent (*Operating Systems Internals*). |
| Computer Networks & Network Security *(2 items)* | `networking-and-network-security` (#4) | Consolidated intentionally into one cohesive domain covering foundational protocols (`OSI`, `TCP/IP`, `DNS`, `HTTP`) and network defense (`Firewalls`, `IDS/IPS`, `Segmentation`, `PCAP`). |
| Web Application Security & API Security *(2 items)* | `web-and-api-security` (#5) | Consolidated cleanly; separates easily via top-level root concepts (`Web Security Fundamentals`, `API Security`, `Injection`, `XSS`, `SSRF`, `Auth & Session`). |
| Application Security, Secure Software Development & DevSecOps *(3 items)* | `application-security-engineering` (#6), `programming-and-software-engineering` (#27), `cloud-and-container-security` (#7) | Broadly covered via `Application Security Engineering` (SDLC, threat modeling, SAST/DAST/SCA, secure coding) plus DevSecOps CI/CD concepts linked cross-domain with Cloud/Container Security and Software Engineering. |
| Cloud Security & Container Security *(2 items)* | `cloud-and-container-security` (#7) | Consolidated cleanly; distinct subtrees separate IAM/cloud control planes from Kubernetes/OCI containers. |
| Identity and Access Management | `identity-and-access-security` (#8) | Direct equivalent (*Identity and Access Security*). |
| Penetration Testing & Ethical Hacking *(2 items)* | `offensive-security-and-red-teaming` (#9) | Consolidated cleanly; penetration testing methodology and red teaming operate as root branches. |
| Security Operations | `defensive-security-and-blue-teaming` (#10) | Covered as primary SOC, SIEM, detection engineering, and blue-team monitoring home. |
| Malware Analysis & Reverse Engineering *(2 items)* | `malware-analysis-and-reverse-engineering` (#11) | Consolidated intentionally (shared static/dynamic analysis, disassemblers, debugging). |
| Vulnerability Research | `vulnerability-research` (#13) | Direct 1:1 match (paired closely with `exploit-development` #12). |
| IoT Security | `iot-and-embedded-systems-security` (#14) | Expanded coverage (*IoT and Embedded Systems Security*). |
| Wireless Security | `wireless-and-rf-security` (#16) | Expanded coverage (*Wireless and RF Security*). |
| Mobile Security | `mobile-security` (#17) | Direct 1:1 match. |
| Cryptography & Post-Quantum Cryptography *(2 items)* | `cryptography-and-post-quantum-cryptography` (#20) | Consolidated cleanly (classical, asymmetric, TLS/PKI + PQC lattice/KEM/signatures), reinforced cross-domain by `quantum-computing-and-quantum-security` (#29) and `mathematics-for-cybersecurity` (#28). |
| Digital Forensics & Incident Response *(2 items)* | `digital-forensics-and-incident-response` (#21) | Consolidated DFIR domain (*Digital Forensics and Incident Response*). |
| Threat Intelligence | `threat-intelligence-and-osint` (#22) | Expanded coverage (*Threat Intelligence and OSINT*). |
| AI and Machine Learning Security | `ai-and-machine-learning-security` (#23) | Direct 1:1 match. |
| Blockchain Security | `blockchain-and-web3-security` (#24) | Expanded coverage (*Blockchain and Web3 Security*). |
| Governance, Risk and Compliance | `governance-risk-and-compliance` (#25) | Direct 1:1 match. |

### 2.2 Additional Seeded Domains & True Taxonomy Gaps

- **10 Additional Seeded Domains Present Beyond the Security-Only Reference List:**
  `computer-architecture` (#2), `exploit-development` (#12), `hardware-and-silicon-security` (#15), `automotive-security` (#18), `industrial-and-ot-security` (#19), `electronics-and-electrical-engineering` (#26), `programming-and-software-engineering` (#27), `mathematics-for-cybersecurity` (#28), `quantum-computing-and-quantum-security` (#29), and `emerging-technology-and-specialised-security` (#30). These represent essential engineering foundations and critical cyber-physical specializations of the SRS taxonomy and must remain intact.
- **Identified Gap — `Privacy Engineering`:**
  The only reference category without a dedicated domain row is **Privacy Engineering** (privacy-by-design, LINDDUN threat modeling, data minimization, anonymization, differential privacy, PETs).
- **Recommended Taxonomy Resolution (`DD-16`):**
  Do **not** split merged domains (which would break stable domain slugs, create half-empty trees at launch, or conflict with the SRS domain baseline) and do **not** add unapproved domains prematurely in Task 1. Model **`Privacy Engineering`** initially as a canonical root concept under `governance-risk-and-compliance` with secondary `concept_domain_memberships` in `application-security-engineering` and `cryptography-and-post-quantum-cryptography`, plus alias discovery (`"Privacy Engineering"`, `"Privacy by Design"`). If usage later justifies a 31st standalone domain, `domains` already supports clean domain addition without schema changes.

---

## 3. Concept Hierarchy Architecture

### 3.1 Canonical Identity & Naming Rules

| Attribute | Convention | Rationale |
| --- | --- | --- |
| `canonical_id` | `CNX:<DOMAIN_CODE>:<CONCEPT_CODE>` (uppercase `A-Z`, `0-9`, `-`, `:`, max `100` chars, matches `^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,99}$`) | **Position-independent.** Never encodes parent path or tree depth so recursive re-parenting never breaks external references or learning targets. Example: `CNX:NET:TCP-THREE-WAY-HANDSHAKE`. |
| `slug` | Concise lowercase `kebab-case` (e.g., `three-way-handshake`, `sql-injection`, `oauth-2-0`, `tls-1-3`) | Clean human-readable `/concepts/:slug` permalinks independent of parent nesting. Disambiguate true homonyms only when semantically distinct (e.g., `nonce-cryptography` vs. `csp-nonce`). |
| Depth Strategy | Practical target depth of **2–4 levels** (`Root Pillar -> Family -> Core Concept -> Mechanism/Technique`), expandable arbitrarily where technical depth warrants (e.g., `Networking -> Protocols -> TCP -> Congestion Control & Flags`). | Prevents overly shallow flat dumps while keeping breadcrumbs and tree exploration scannable for learners. |

### 3.2 Canonical Deduplication & Cross-Domain Attribution

Concepts representing a single underlying technical mechanism must exist **once** as a single canonical record:
- **`DNS`**: Primary domain `networking-and-network-security`; secondary domains `defensive-security-and-blue-teaming`, `threat-intelligence-and-osint`, `web-and-api-security`.
- **`TLS` / `HTTPS`**: Primary domain `cryptography-and-post-quantum-cryptography` (or `networking-and-network-security` cleanly aligned consistently across the graph); secondary domains `networking-and-network-security`, `web-and-api-security`, `application-security-engineering`.
- **`OAuth 2.0` & `OpenID Connect`**: Primary domain `identity-and-access-security`; secondary domain `web-and-api-security`.
- **`Container Isolation` / `Linux Namespaces & cgroups`**: Primary domain `operating-systems-internals`; secondary domain `cloud-and-container-security`.
- **`Cross-Site Scripting (XSS)` / `SQL Injection` / `SSRF`**: Single canonical concept under `web-and-api-security` with sub-concepts (`Reflected XSS`, `Stored XSS`, `DOM-Based XSS`) and secondary membership in `application-security-engineering` (remediation/prevention) and `offensive-security-and-red-teaming` (exploitation).

### 3.3 Aliases & Typed Relationships

- **Aliases (`concept_aliases`):** Capture standard acronyms (`XSS`, `SQLi`, `SSRF`, `CSRF`, `BOLA`, `IDOR`, `PKI`, `MTU`, `ASLR`, `DEP`), abbreviations, RFC/standard terms, and common synonyms (`Broken Object Level Authorization` -> `BOLA` / `IDOR` mapped carefully with explicit relationship or alias notes). Because `normalized_alias` enforces per-concept uniqueness and `suggest_knowledge` / `search_knowledge` boost exact aliases, synonyms remain discoverable without duplicating concepts.
- **Typed Relationships (`concept_relationships`):**
  - Strictly reserve `'prerequisite'` and `'depends_on'` for true learning/architectural dependencies (validated globally as a single strict DAG before DB write, avoiding triggers tripping `prevent_relationship_cycle`). Example: `OSI Model` / `IP Addressing` -> `prerequisite` -> `TCP` -> `prerequisite` -> `Three-Way Handshake` -> `prerequisite` -> `HTTP` -> `prerequisite` -> `HTTPS / TLS`.
  - Use `'related_to'`, `'part_of'`, `'implements'`, `'alternative_to'`, and `'extends'` for cross-cutting links (e.g., `OpenID Connect` `extends` `OAuth 2.0`; `HTTPS` `implements` `TLS`; `ChaCha20-Poly1305` `alternative_to` `AES-GCM`).

### 3.4 Standardized Content Structure (`concept_revisions`)

Every published concept revision follows a consistent baseline pedagogical structure validated via `revisionContentInputSchema`:
- **`title`** (2–200 chars), **`summary`** (2–4 sentence concise executive definition for previews/snippets), **`difficulty`** (`beginner` | `intermediate` | `advanced` | `research`), **`estimatedMinutes`** (realistic reading/study estimate).
- **`learningObjectives`** (3–5 concrete measurable takeaways per main concept; 2–3 for narrow sub-concepts).
- **`sections`** (ordered `order: 0, 1, 2...` with deterministic `id` like `overview`, `mechanics`, `security-implications`, `mitigations`):
  1. `Core Mechanics & Architecture` (`How it works technically`)
  2. `Security Threats & Attack Surface` (or `Engineering Trade-offs` for CS/Math concepts)
  3. `Defenses, Best Practices & Verification`
- **`examples`**: Non-empty only when authentic, educational technical examples exist (e.g., HTTP request/response flow, parameterized SQL snippet vs. vulnerable concatenation, packet header layout, cryptographic primitive construction). Never insert placeholder code.

---

## 4. Resource Taxonomy and Metadata Strategy

### 4.1 Category Coverage Mapped to Seeded `resource_categories`

All curated resources map cleanly onto the 15 pre-seeded `resource_categories`:
- **Primary Authoritative Categories:** `official_documentation`, `standard_specification`, `rfc_document`, `cve_reference`, `security_advisory`, `research_paper`, `book`.
- **Instructional & Applied Categories:** `online_course`, `video_lecture`, `interactive_lab`, `tutorial`, `article_blog`, `repository`, `tool_reference`, `other`.

### 4.2 Authoritative Publisher Priority Tiers

| Priority Tier | Sources | Metadata Guarantees |
| --- | --- | --- |
| **Tier 1 (Foundational Specs & Bodies)** | IETF RFC Editor (`rfc-editor.org`), NIST CSRC (`csrc.nist.gov` + DOIs), OWASP (`owasp.org`, `cheatsheetseries.owasp.org`), MITRE (`attack.mitre.org`, `cwe.mitre.org`), CISA (`cisa.gov`), FIRST (`first.org`), ISO/IEEE/W3C open specs | Canonical stable URLs, official document identifiers (`standard_identifier`, `doi`), clear revision dates. |
| **Tier 2 (Platform, Vendor & Academic)** | Linux Foundation / Kernel docs, Microsoft Learn Security, Google Security Docs, Cloudflare Learning Center / Docs, Mozilla MDN Web Docs, Official Rust/Python/Go docs, MIT OCW / Stanford / UC Berkeley open courseware, peer-reviewed papers (USENIX, IEEE S&P, ACM CCS, NDSS, IACR ePrint) | Stable archival/university or primary vendor URLs, accurate `author`/`publisher`, explicit `access_type` (`free` vs. `paid`/`freemium`), verified `type_metadata`. |
| **Tier 3 (Practice Labs & Open-Source Repos)** | PortSwigger Web Security Academy (`interactive_lab`), pwn.college, CryptoHack, OverTheWire, vetted GitHub repositories (`repository` with `host`/`owner`/`repository_name`/`normalized_repo_key`) & CyberNexus-referenced official tools (`tool_reference`) | Canonical root/org repo URLs avoiding ephemeral personal forks; clear distinction between `free` labs and `freemium`/`paid` tiers. |

### 4.3 Metadata & Nullability Discipline

- Fields without verifiable ground truth (`isbn`, `doi`, `publication_date`, `source_updated_at`, `author`, `estimated_minutes`, `license`, `thumbnail_url`) **remain strictly `null` or omitted** from `type_metadata`. Zero fabricated metadata.
- `type_metadata` must strictly match category schemas in `src/modules/resources/schemas/resource.schemas.ts`:
  - `book`: `{ isbn?, edition?, series?, page_count? }`
  - `research_paper`: `{ doi?, venue?, volume?, issue?, pages?, arxiv_id? }`
  - `online_course`: `{ platform?, instructor?, duration_hours?, certificate_available? }`
  - `repository`: `{ host?, owner?, repository_name?, primary_language?, default_branch? }`
  - `tool_reference`: `{ official_website?, documentation_url?, installation_url?, supported_platforms? }`
  - `standard_specification` / `rfc_document`: `{ issuing_organization?, standard_identifier?, version? }`
- **Difficulty Separation:** Populate resource `difficulty` strictly using `beginner | intermediate | advanced | expert` (never `'research'`).
- **URL Deduplication Discipline:** Enforce canonical URL normalization matching `enforce_resource_invariants` + DOI + ISBN + `github.com/owner/repo` key collision checks so one canonical textbook, RFC, or OWASP Cheat Sheet maps to N relevant concepts via `concept_resources` (`primary_reference`, `specification`, `deep_dive`, `hands_on_lab`, `tutorial`, `supplemental`) without ever creating duplicate `resources` rows.

---

## 5. Initial Content Coverage Plan & Scale Evaluation

### 5.1 Evaluation of Proposed Planning Targets

| Metric | Prompt Planning Target | Critical Assessment |
| --- | --- | --- |
| Knowledge Domains | Reuse existing **30** | **Optimal.** Matches SRS baseline and avoids empty splinter domains. |
| Main Concepts | **300–500** (~10–17 per domain) | **Realistic at Full Milestone Completion (M12.3).** Across 30 domains, ~12 main concepts per domain equals ~360 main pillars, which provides serious breadth without bloat. |
| Nested Sub-Concepts | **1,000+** (~2–4 children per main concept) | **Realistic only with Phased Delivery (M12.1 -> M12.3).** Attempting 1,300+ deep technical revisions with high-accuracy Markdown, learning objectives, DAG prerequisites, and verified resources in a single unsplit batch risks superficial boilerplate ("AI-slop" paragraphs) or weak URL verification. |
| Verified Resources | **300–500** verified links | **Practical & High-Value.** ~10–17 thoroughly verified, non-broken authoritative resources per domain (~1–3 high-signal links attached per major subtree via `concept_resources` cross-linking) is sustainable to audit live HTTP status + metadata accuracy. |

### 5.2 Coverage Balance Across All 30 Domains

1. **Wave 1 — Core Security & Computing Pillars (High Density: ~12–20 main + 40–65 sub-concepts/domain; ~12–25 resources/domain):**
   - `computer-science-fundamentals`, `operating-systems-internals`, `networking-and-network-security`, `web-and-api-security`, `application-security-engineering`, `cryptography-and-post-quantum-cryptography`, `identity-and-access-security`, `cloud-and-container-security`, `defensive-security-and-blue-teaming`, `offensive-security-and-red-teaming`, `digital-forensics-and-incident-response`.
2. **Wave 2 — Specialized Technical Security (Medium Density: ~10–14 main + 25–40 sub-concepts/domain; ~8–15 resources/domain):**
   - `malware-analysis-and-reverse-engineering`, `exploit-development`, `vulnerability-research`, `iot-and-embedded-systems-security`, `wireless-and-rf-security`, `mobile-security`, `threat-intelligence-and-osint`, `ai-and-machine-learning-security`, `governance-risk-and-compliance`, `programming-and-software-engineering`, `computer-architecture`, `mathematics-for-cybersecurity`.
3. **Wave 3 — Domain-Specific & Frontier Disciplines (Focused High-Quality Baseline: ~8–12 main + 20–30 sub-concepts/domain; ~6–12 resources/domain):**
   - `hardware-and-silicon-security`, `automotive-security`, `industrial-and-ot-security`, `blockchain-and-web3-security`, `electronics-and-electrical-engineering`, `quantum-computing-and-quantum-security`, `emerging-technology-and-specialised-security`.
4. **Toolkit Alignment:** Prioritize canonical concepts and verified resources referenced by the 20 built-in utilities and 26 external tools (`toolkit/data/*.ts`, e.g., `TCP`, `DNS`, `HTTP`, `TLS`, `JWT`, `HMAC`, `AES-GCM`, `Packet Analysis`, `Memory Forensics`, `Binary Analysis`, `Kubernetes`, `IaC Security`) so detail pages resolve live `SearchProvider` recommendations immediately upon population.

---

## 6. Recommended Dataset Format & Directory Structure

### 6.1 Format Evaluation

| Approach | Assessment | Verdict |
| --- | --- | --- |
| **Monolithic `supabase/seed.sql`** | Direct SQL inserts fail `enforce_revision_governance` (requires `'draft'` insert + RPC transitions) and `enforce_resource_invariants` (strips `'verified'` stamps). Writing JSONB sections + long Markdown in escaped SQL strings becomes unreadable, hard to Zod-validate offline, and mixes schema bootstrap with bulk editorial data. | **Reject** for full catalogue (keep `seed.sql` strictly for base roles/bootstrap). |
| **Phase 8 Browser CSV/JSON UI (`IngestionAdminPanel`)** | Strictly capped at `250` rows and `2 MiB` per job (`INGESTION_MAX_BATCH_ITEMS`). Confirmed code gaps: TS `stagedConceptPayloadSchema` omits `sections`/`examples`, and SQL `publish_ingestion_items` does **not** import `concept_relationships`, resource `publication_date`/`source_updated_at`, or `concept_resources.association_type` / `relevance_description`. | **Reject** as primary bulk mechanism (reserve UI for ad-hoc admin curation). |
| **Version-Controlled Modular JSON Dataset + Offline Zod Validator + Idempotent Admin CLI (`data/knowledge/v1/` + `scripts/knowledge/`)** | Zero extra runtime dependencies (`AGENTS.md` §3), Prettier-formatted, modular per-domain shards cleanly reviewable in Git PRs, deterministic offline DAG/schema/duplicate checks prior to DB touch, idempotent SHA-256 content-hash diffing, and full support for all canonical tables & governance RPCs. | **Recommended Architecture (`DD-16`).** |

*(Optional authoring ergonomics: if individual concept explanations grow large, long `body_markdown` sections can be stored inline in per-domain JSON files cleanly formatted, or factored into sibling `.md` files referenced relative to the domain bundle cleanly — initial dataset v1 recommends single self-contained domain JSON files + optional `.md` extraction only if files exceed ~2,000 lines.)*

### 6.2 Proposed Repository Structure

```text
data/
└── knowledge/
    └── v1/
        ├── manifest.json                         # Dataset semver, schemaVersion, domain/file index, milestone wave tags
        ├── concepts/
        │   ├── 01-computer-science-fundamentals.json
        │   ├── 04-networking-and-network-security.json
        │   ├── 05-web-and-api-security.json
        │   ├── ...                               # 1 file per domain slug (30 domain files cleanly partitioned)
        │   └── 30-emerging-technology-and-specialised-security.json
        ├── relationships/
        │   ├── core-prerequisites.json           # Cross-domain & foundational prerequisite/depends_on DAG edges
        │   └── cross-domain-links.json           # implements, extends, alternative_to, part_of, related_to edges
        ├── resources/
        │   ├── standards-and-rfcs.json           # IETF, NIST, ISO, CWE, MITRE ATT&CK
        │   ├── official-docs-and-guides.json     # OWASP, CISA, MDN, Linux, Microsoft, Google, Cloudflare
        │   ├── courses-books-and-papers.json     # University courses, textbooks, peer-reviewed papers
        │   └── labs-repos-and-tools.json         # Practical labs, vetted GitHub repos, external tool manuals
        └── verifications/
            └── verified-ledger.json              # Machine-generated + human-reviewed verification evidence log (never hand-faked)

scripts/
└── knowledge/
    ├── dataset.schemas.ts                        # Strict Zod schemas reusing content/knowledge/resource Zod rules
    ├── validate-dataset.ts                       # Offline validator: schema, cycle detection, uniqueness, URL normalization
    ├── verify-resource-urls.ts                   # Explicit owner-run SSRF-safe HTTP pre-flight check writing ledger evidence
    └── import-dataset.ts                         # Idempotent authenticated CLI importer driving canonical RPCs & cleanup/diffs
```

### 6.3 Example Dataset Entries (Canonical Format)

**Concept JSON entry (`data/knowledge/v1/concepts/04-networking-and-network-security.json`):**
```json
{
  "domainSlug": "networking-and-network-security",
  "concepts": [
    {
      "canonicalId": "CNX:NET:TCP",
      "slug": "transmission-control-protocol",
      "name": "Transmission Control Protocol (TCP)",
      "parentSlug": "network-protocols",
      "shortDescription": "Connection-oriented, reliable, byte-stream transport protocol providing ordered delivery, flow control, and congestion control.",
      "secondaryDomainSlugs": ["defensive-security-and-blue-teaming"],
      "difficulty": "beginner",
      "estimatedMinutes": 35,
      "aliases": [
        { "alias": "TCP", "aliasType": "acronym" },
        { "alias": "RFC 9293", "aliasType": "common_term" }
      ],
      "revision": {
        "title": "Transmission Control Protocol (TCP)",
        "summary": "TCP provides reliable, ordered, full-duplex byte-stream transport over IP networks using sequence numbers, acknowledgments, and state machines.",
        "bodyMarkdown": "...",
        "learningObjectives": [
          "Explain TCP connection establishment, state transitions, and graceful termination.",
          "Contrast TCP reliability mechanisms with stateless UDP datagram delivery."
        ],
        "sections": [
          {
            "id": "architecture",
            "heading": "Protocol Mechanics & Header Fields",
            "bodyMarkdown": "...",
            "order": 0
          }
        ],
        "examples": [],
        "changeSummary": "Initial verified dataset publication (v1.0.0)."
      }
    }
  ]
}
```

**Resource JSON entry (illustrating verified external evidence from `csrc.nist.gov` + `doi.org`):**
```json
{
  "resources": [
    {
      "slug": "nist-sp-800-53-rev5",
      "title": "NIST SP 800-53 Rev. 5: Security and Privacy Controls for Information Systems and Organizations",
      "url": "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
      "resourceTypeKey": "standard_specification",
      "description": "Catalog of security and privacy controls for information systems and organizations protecting operations, assets, and individuals from diverse threats.",
      "publisher": "National Institute of Standards and Technology (NIST)",
      "author": "Joint Task Force",
      "difficulty": "intermediate",
      "accessType": "free",
      "language": "en",
      "estimatedMinutes": null,
      "publicationDate": null,
      "sourceUpdatedAt": null,
      "license": null,
      "typeMetadata": {
        "issuing_organization": "NIST",
        "standard_identifier": "NIST SP 800-53 Rev. 5",
        "version": "Revision 5"
      },
      "conceptLinks": [
        {
          "conceptSlug": "governance-risk-and-compliance-fundamentals",
          "associationType": "specification",
          "relevanceDescription": "Foundational federal and enterprise control framework mapped across technical and administrative safeguards.",
          "displayOrder": 0
        }
      ]
    }
  ]
}
```
*(Notice: optional date/duration/license fields not directly verified stay strictly `null`, and `"verified"` status lives exclusively in `verifications/verified-ledger.json` only after real HTTP + content verification passes.)*

---

## 7. Source Verification Methodology

Every external resource must pass a deterministic **4-gate verification pipeline** before entering `verified` state:

1. **Gate 1 — SSRF & URL Safety Check:** URL passes `validateExternalResourceUrl()` (`src/modules/resources/utilities/urlSecurity.ts` parity with `private.is_safe_external_url`): HTTPS preferred (HTTP allowed only when canonical authority has no HTTPS equivalent, never private/loopback/link-local/metadata IPs, no embedded credentials, no backslashes, no URL shorteners).
2. **Gate 2 — Canonical Identity & Duplicate Check:** Compute normalized canonical URL (matching DB trigger stripping tracking params & trailing non-root slashes), DOI, ISBN-10/13, and `host/owner/repo` key; fail if two distinct entries collide or resolve to an existing record.
3. **Gate 3 — Live Network Reachability & Redirect Inspection (`scripts/knowledge/verify-resource-urls.ts`):**
   - Explicitly invoked operator CLI command (separate from pure offline unit tests).
   - Sends HTTP `HEAD` (falling back to bounded `GET` `Range: bytes=0-4095`) with strict timeout (`8s`), max redirects (`3`), and SSRF validation on every redirect hop.
   - Records actual `httpStatus`, final resolved canonical URL, TLS check status, page `<title>` snippet, and timestamp into `data/knowledge/v1/verifications/verified-ledger.json`.
   - Any resource returning `404`, `410`, timeout, or unexpected parked/error page is **blocked from `verified` publication** (or flagged `'needs_review'` / `'broken'` if updated later).
4. **Gate 4 — Relevance & Metadata Audit:** Human review confirms the target actually matches the claimed `publisher`, `author`, `title`, `accessType`, and `conceptLinks` relevance. Only entries present in `verified-ledger.json` with valid HTTP `2xx` + human check confirmation are eligible for `verify_resource(..., 'verified')` during dataset import; all other entries stay `'unverified'` in staging.

---

## 8. Idempotent Import Strategy

1. **Strict Offline Pre-Validation (`npm run dataset:validate`):**
   - Validates 100% of files against Zod schemas before any network or DB call.
   - Verifies every `domainSlug`, `secondaryDomainSlugs`, `parentSlug`, `conceptSlug`, and `resourceTypeKey` resolves cleanly.
   - Topologically sorts `concepts` by `parentSlug` and rejects missing parents or parent cycles immediately.
   - Builds the combined `prerequisite` + `depends_on` directed graph and rejects any cycle before writing to PostgreSQL.
   - Detects intra-dataset duplicate `canonicalId`, `slug`, `normalized_alias` (per concept), `canonical_url`, `doi`, `isbn`, `repoKey`, and `(source, target, relationship_type)`.
2. **Authenticated Governance-Safe Execution (`npm run dataset:import`):**
   - Authenticates against local/target Supabase via a dedicated curator/administrator account configured via CLI environment variables (`CYBERNEXUS_IMPORTER_EMAIL`, `CYBERNEXUS_IMPORTER_PASSWORD` — strictly server/operator CLI env only, **never `VITE_*`**, never committed). Using real Supabase Auth gives every mutation a valid non-null `auth.uid()` satisfying all `private.current_user_has_role('administrator')` checks cleanly without disabling RLS or modifying migrations.
   - Supports `--dry-run`, `--domain=<slug>`, and `--wave=<1|2|3>` flags so batches can be imported incrementally.
   - Computes deterministic SHA-256 hashes over canonical concept metadata and revision content payloads (`title`, `summary`, `bodyMarkdown`, `sections`, `learningObjectives`, `examples`, `difficulty`, `estimatedMinutes`, `changeSummary`):
     - **If concept + revision payload matches currently published revision -> strict NO-OP (zero duplicate revisions, zero redundant audit noise).**
     - **If concept exists and revision changed -> creates next `revision_number` in `'draft'`, advances cleanly, publishes, and archives prior revision (preserving full rollback history!).**
     - **If domain membership, alias, relationship, or `concept_resources` changed -> idempotent upsert / additive diff sync.**
3. **Resumability & Partial-Batch Isolation:**
   - Commits concepts cleanly per validated unit (topological waves: root domains concepts level 0 -> level 1 -> level 2 -> ...) rather than holding multi-thousand-row locks in one giant transaction, logging exact counts (`created`, `updated`, `unchanged`, `verifiedResources`, `skippedUnverified`, `errors`) into a deterministic import summary report.
   - Refreshes search documents automatically via existing DB triggers, with optional post-run `rebuild_search_documents()` parity verification (`assert search_documents count == published_domains + published_concepts + verified_resources`).
4. **Fresh Local Bootstrap Integration:**
   - Keep `supabase/seed.sql` lean (roles only) so `npm run db:reset` and pgTAP tests remain fast and independent of editorial volume; document one follow-up npm command (`npm run dataset:import -- --wave=pilot` or full import) cleanly in `README.md` / operator scripts, optionally backed by a pre-validated local dev fixture smoke seed for E2E.

---

## 9. Publication and Verification Workflow

1. **Concept Workflow Alignment:**
   - Operator runs `npm run dataset:validate` -> `npm run dataset:import -- --dry-run` -> `npm run dataset:import`.
   - Inside `import-dataset.ts`, newly created concepts & revisions explicitly traverse the canonical database state machine (`draft -> under_review -> verified` via `public.transition_revision_status` with `"Dataset validator passed"` comment -> `published` via `public.publish_concept_revision`).
   - Direct SQL overrides of `concepts.status` or `concept_revisions.status` are strictly prohibited.
2. **Resource Workflow Alignment:**
   - Every new resource enters `public.create_resource()` in `'unverified'` state (`status = 'unverified'`).
   - Only resources holding a valid matching record in `verifications/verified-ledger.json` (with live HTTP status + checked timestamp matching canonical URL) invoke `public.verify_resource(p_resource_id, 'verified', 'automated_http_check', p_verification_notes, p_http_status, p_next_review_at)` (e.g. `next_review_at = +180 days`).
   - Resources without verified ledger confirmation remain `'unverified'` and invisible to learners until an admin reviews them in `/admin` (`ResourceAdminPanel`).
3. **Rollbacks & Updates (`v1.0.0 -> v1.1.0`):**
   - Updating a concept explanation in Git cleanly bumps `concept_revisions.revision_number` upon re-import, keeping historical versions intact for LCS diff inspection and rollback in `/admin`.
   - Changing a resource `url` triggers existing `url_change_invalidation` -> `'needs_review'` unless accompanied by fresh `verified-ledger.json` proof.

---

## 10. Frontend Impact Assessment & Discovery Audit

Auditing existing frontend components and RPCs against a 1,300+ concept and 300–500 resource payload identified these concrete UI, query, and pagination impacts:

| Surface / Module | Current Observed Implementation | Impact at Populated Scale (`1,300+` concepts, `500` resources) | Recommended Action |
| --- | --- | --- | --- |
| **Overview (`/`, `HomeOverviewPage.tsx`)** | Renders static placeholder text (`"Phase 4.3 · Knowledge Core & Governance"`, `"10 placeholder routes"`) without live platform counts or quick-entry links. | New content remains invisible from the landing page unless users click into `/explore` or `/search`. | **Polish in M12.1:** Replace placeholder wording cleanly and surface live published domain/concept/verified-resource counts + featured domains. |
| **Explore (`/explore`, `ExplorePage.tsx`)** | `listPublishedDomains()` loads all 30 domains (`30 << 1000` `max_rows` limit), client-filtered nicely with alias lookup. | **Works cleanly** at 30 domains. | Keep unchanged; verify visual density across 30 populated cards (e.g. domain concept count badges optional). |
| **Domain Detail (`/domains/:slug`, `DomainDetailPage.tsx` & `knowledgeService.ts:183-216`)** | `listConceptsForDomain(domainId)` fetches ALL `concept_domain_memberships` for the domain and runs `.in("id", conceptIds)` without chunking or pagination. | **High Risk:** If a broad domain exceeds ~150–250 concepts, `.in("id", [...uuids])` risks PostgREST HTTP GET URL length rejection (`414 URI Too Long`); above `1,000` rows in one domain it hits `api.max_rows = 1000`. | **Fix in M12.1:** Replace unchunked `.in("id", conceptIds)` with an inner join (`concept_domain_memberships!inner` / dedicated SQL RPC `get_domain_concept_tree(p_domain_id)`) or paginated/chunked retrieval. |
| **Recursive Concept Tree (`ConceptTree.tsx:29`)** | `const [expanded, setExpanded] = useState(true);` opens **every node expanded by default**. | **Usability Risk:** A domain with 60–120 multi-level concepts becomes a 200+ line wall on initial load. | **Fix in M12.1:** Default `depth === 0` (main concepts) expanded and `depth >= 1` collapsed (or thresholded by node count), plus an "Expand All / Collapse All" toolbar control. |
| **Concept Detail (`/concepts/:slug`, `ConceptDetailPage.tsx`)** | Queries single concept, published revision, ancestors RPC, direct children, memberships, aliases, bidirectional relationships, and `listResourcesForConcept` (`resourceService.ts:187`). | **Scales cleanly** per concept (scoped to direct neighbors & attached resources). Confirmed learner safety: `concept_resources` & `relatedRows` filter strictly to `published` concepts and `verified` resources. | Verify deep-breadcrumb layout responsiveness for depth >= 4 and cap/sort `relatedRows` cleanly if needed. |
| **Search (`/search`, `PostgresSearchProvider.ts` & `20261204000100`)** | Uses `search_knowledge` (server-side paginated `max 50/page`, FTS + `pg_trgm`, `3s` timeout) & `suggest_knowledge` RPCs. | **Already benchmarked cleanly at 10,000 docs** in Phase 12 (`9.9 ms – 65.3 ms`). Published/verified gating enforced in SQL. | Verify alias & acronym ranking once real concepts + aliases populate (`SQLi`, `XSS`, `BOLA`, `RFC 9110`). |
| **Resources (`/resources`, `ResourcesPage.tsx` & `resourceService.ts`)** | `listVerifiedResources()` uses server-side pagination (`12/page`) & `.eq("status", "verified")`; `DomainResourcesSection` uses `list_domain_resources` RPC (`6/page`). | **Works cleanly for 300–500 resources** (`verified` requirement aligns with Gate 4). Note: `/resources` filters by category/difficulty/access/sort only (keyword + domain filtering live on `/search`). | Account strictly for Verified-only visibility in M12 rollout; optionally add domain filter facet cleanly on `/resources` if needed. |
| **Learning Plans (`LearningPlansPage.tsx` & `ConceptSearchPicker.tsx`)** | `ConceptSearchPicker` delegates cleanly to `useSearchQuery({ entityTypes: ["concept"], pageSize: 6 })`! | **Scales seamlessly** past 1,500+ concepts without dropdown bloat. | Zero blocking changes needed; prerequisite readiness banners become genuinely useful once `prerequisite` DAG edges exist. |
| **Toolkit (`toolkitService.ts`)** | Resolves live published concepts & verified resources via `getSearchProvider()`. | **Zero regressions** — existing 20 utilities & 26 tools automatically gain richer real concept/resource links! | Align concept naming/aliases cleanly with toolkit `relatedConcepts` terms during M12.1/M12.2 authoring. |
| **Admin Workspace (`ConceptAdminPanel.tsx`, `ResourceAdminPanel.tsx`, `knowledgeService.ts:447`, `resourceService.ts:359`)** | `listAllConcepts()` fetches ALL concepts (`SELECT * FROM concepts`) without pagination; `ResourceAdminPanel` populates `<select>` directly from `useAdminConceptsQuery()` (`all concepts`). `listAdminResources()` also fetches unpaginated rows. | **Critical Breakage Past 1,000 Concepts:** PostgREST `api.max_rows = 1000` will **silently truncate `listAllConcepts()` at 1,000 rows** once sub-concepts reach M12.2/M12.3 scale (~1,300+), hiding concepts alphabetically after row 1,000 from Admin management and Resource association pickers! | **Fix before M12.2 (`M12.1` deliverable):** Add server-side search/paginated `listAdminConceptsPaginated` & `listAdminResourcesPaginated` and swap plain `<select>` concept pickers in Admin panels for searchable `ConceptSearchPicker` / async lookup. |

---

## 11. Validation and Testing Strategy

### 11.1 Automated Pre-Import & Post-Import Integrity Checks

1. **Offline Dataset Test Suite (`tests/unit/dataset-validation.test.ts` + CLI `dataset:validate`):**
   - Missing or unpublished `domainSlug` / `secondaryDomainSlugs`.
   - Missing `parentSlug` or circular `parentSlug` cycles.
   - Cycles across combined `prerequisite` + `depends_on` relationship graph.
   - Duplicate `slug`, duplicate `canonicalId`, duplicate per-concept `normalized_alias`, duplicate `(source, target, relationshipType)`, duplicate canonical URLs, duplicate `doi`, duplicate `isbn`, duplicate `normalized_repo_key`.
   - Invalid concept vs. resource `difficulty` enum misuse (`research` vs. `expert`).
   - Malformed SSRF/private/credentialed/placeholder URLs (`example.com`, `localhost`, `127.0.0.1`, `TODO`, empty `verification_notes`).
   - Empty or malformed `sections`/`learningObjectives`/`examples`/`typeMetadata`.
2. **Post-Import Database & Security Integration Verification (`supabase/tests/` + CLI Smoke Audit):**
   - **Zero-orphan verification:** Query DB ensuring 0 published concepts have `published_revision_id IS NULL`, 0 concept/relationship cycles exist, and every `primary_domain_id` appears cleanly in `concept_domain_memberships`.
   - **Publication & RLS Leakage Test:** Query DB as `anon` and `learner` roles confirming zero `draft` / `under_review` / `verified`-but-unpublished concepts or revisions and zero `unverified` / `needs_review` / `broken` / `archived` resources are returned via REST or `search_knowledge` / `suggest_knowledge`.
   - **Search Parity Verification:** Assert `search_documents` counts (`domain`, `concept`, `resource`) match published/verified entity counts and test real synonym/acronym resolution (`XSS` -> Cross-Site Scripting, `SQLi` -> SQL Injection, `BOLA`, `RFC 9110`).
   - **Fresh Local Installation Verification Runbook:**
     1. Run `npm run db:reset` (clean roles + 30 domains + 15 categories).
     2. Provision/use local admin curator credentials in `.env.local` (gitignored).
     3. Run `npm run dataset:validate`.
     4. Run `npm run dataset:import` cleanly **twice** -> confirm Pass 2 produces `0` new creates and `0` duplicate errors (**strict idempotency**).
     5. Run `npm run db:test`, `npm test`, and Playwright E2E discovery smoke (`/` -> `/explore` -> `/domains/...` -> `/concepts/...` -> `/search` -> `/resources`).

---

## 12. Estimated Volume, Effort & Incremental Milestones

### 12.1 Revised Volume Breakdown by Wave

| Wave / Subphase | Domain Scope | Main Concepts | Nested Sub-Concepts | Relationships (`prereq` + `related`) | Verified Resources | Estimated Effort |
| --- | --- | --- | --- | --- | --- | --- |
| **M12.1 — Tooling, Frontend Fixes & Pilot Core** | Infrastructure + 3 Pilot Domains (`Computer Science Fundamentals`, `Networking and Network Security`, `Web and API Security`) | **35–45** | **110–150** *(~150–195 total concepts)* | **80–120** | **45–60** | 1 focused implementation sprint (pipeline + scalability fixes + verified pilot) |
| **M12.2 — Core Technical & Security Domains** | Next 12 high-priority domains (OS, AppSec, Cloud/Containers, IAM, Offensive, Defensive, DFIR, Crypto/PQC, Malware/RE, Vulnerability Research, Threat Intel, GRC) | **+160–220** *(Cum: 195–265)* | **+500–650** *(Cum: 610–800 sub; ~800–1,065 total)* | **+300–450** | **+170–240** *(Cum: 215–300)* | 2–3 incremental curation batches (4–6 domains per verified PR) |
| **M12.3 — Specialized & Frontier Domains** | Remaining 15 engineering, hardware, cyber-physical & specialized domains (Architecture, Exploit Dev, IoT, Hardware, Wireless, Mobile, Automotive, OT, AI/ML Sec, Blockchain, Electronics, SWE, Math, Quantum, Emerging) | **+130–180** *(Total: 325–445)* | **+420–550** *(Total: 1,030–1,350 sub; 1,355–1,795 concepts)* | **+250–350** | **+120–160** *(Total: 335–460)* | 2 incremental curation batches + full verification/benchmark re-run |

### 12.2 Recommended Sub-Milestones Under Phase 13 (Coding Subphase 4.12 / M12)

1. **Task 1 (Current Milestone — Complete at Review):** Content architecture audit, domain gap evaluation, dataset & idempotent pipeline design (`docs/CONTENT_POPULATION_PLAN.md`), and governance alignment.
2. **M12.1 (Task 2 — Pilot & Infrastructure Hardening):**
   - Implement `scripts/knowledge/` (Zod validator, URL verifier writing `verified-ledger.json`, idempotent CLI importer).
   - Remediate critical scaling bugs found in §10 (`listAllConcepts` / `ResourceAdminPanel` 1,000-row cap, `listConceptsForDomain` unchunked `.in(...)` URL risk, `ConceptTree` default expand depth, `HomeOverviewPage` live metrics).
   - Author, live-verify, and publish the **Pilot Core Dataset** (~150–195 concepts across CS Fundamentals, Networking/Network Security, Web & API Security + ~45–60 verified OWASP/IETF/NIST resources).
   - Verify full idempotency (`2x` import), FTS/trigram search, RLS isolation, and Playwright UI journeys.
3. **M12.2 (Task 3 — Core Security & Systems Expansion):**
   - Author and verify Wave 2 (~12 core domains -> cumulative ~200–265 main, ~800–1,065 total concepts, ~215–300 verified resources), cross-domain memberships, and prerequisite DAGs aligned with built-in utilities & external tools.
4. **M12.3 (Task 4 — Specialized Domains & Full Catalogue QA):**
   - Author and verify Wave 3 (all 30 domains covered, ~325–445 main, ~1,030+ nested sub-concepts, ~335–460 verified resources).
   - Run full regression verification (`db:reset`, `dataset:validate`, `dataset:import`, `db:test`, Vitest, PostgreSQL `EXPLAIN ANALYZE` search re-benchmark at actual dataset size, Playwright E2E, production build).

---

## 13. Risks & Open Design Questions (`DD-16`)

| Risk / Open Question | Impact | Proposed Default / Mitigation |
| --- | --- | --- |
| **Q1 (`Privacy Engineering` domain handling)** | Adding a 31st domain vs. modeling as root concept under GRC + cross-domain memberships. | **Default:** Keep 30 existing domains intact; model Privacy Engineering as root concept with aliases & secondary memberships unless owner instructs adding domain #31. |
| **Q2 (Local `db:reset` vs. dataset population boundary)** | Embedding 1,500+ records directly in `supabase/seed.sql` breaks governance triggers and slows test DB resets. | **Default:** Keep `supabase/seed.sql` minimal (roles only); run `npm run dataset:import` cleanly as an idempotent repeatable step (with a tiny optional dev fixture or pilot flag for local dev). |
| **Q3 (Operator curator credentials for CLI import)** | Governance RPCs check `auth.uid()` + `'administrator'` role; local clean DB starts with zero `auth.users`. | **Default:** CLI reads local/staging curator credentials from gitignored env vars (after seeding or signing up an admin user cleanly per local runbook) rather than weakening DB RLS or RPC checks. |
| **R1 (Link rot across 300–500 external URLs)** | Live sites change URLs or block automated `HEAD` probes via WAFs. | Use `next_review_at` scheduling already present on `resources`, allow fallback `GET` range probe + audited manual verification fallback in `verified-ledger.json` for WAF-guarded authoritative sites (recorded transparently as `manual_admin_review`), and never auto-verify errors. |
| **R2 (Admin dropdown & `.in(...)` 1,000-row breaks)** | Beyond 1,000 concepts, admin selectors truncate concepts and large domains risk long REST URLs. | Remediate in **M12.1** before expanding beyond pilot volume. |
