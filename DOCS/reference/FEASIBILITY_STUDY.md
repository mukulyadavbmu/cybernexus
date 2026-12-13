CyberNexus — Feasibility Study

Document ID: CNX-FS-001
Version: 1.1
Date: December 2, 2026
Status: Final Draft — Pending Owner Approval
Requirements baseline: CyberNexus SRS v1.0
Budget target: ₹0 initial development budget

1. Executive Summary

CyberNexus is technically feasible using an open-source frontend stack and selected free-tier cloud services.

The recommended architecture remains:

| Layer | Recommended technology |
| --- | --- |
| Frontend | React + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui + Lucide |
| Frontend hosting | Cloudflare Pages |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth — email/password |
| Backend functions | Supabase Edge Functions |
| File storage | Supabase Storage |
| Initial search | PostgreSQL Full-Text Search + pg_trgm |
| Search abstraction | SearchProvider interface |
| Knowledge architecture | Recursive relational knowledge graph |
| AI integration | Provider-independent AI adapter |
| Local AI | Ollama |
| Offline access | PWA + IndexedDB |
| Version control | GitHub |
| Testing | Vitest + Playwright |

The revised architecture adds four important capabilities:

- A content versioning and rollback system.

- A dedicated resource management system.

- A staged content ingestion pipeline.

- Application-wide security controls and auditability.

Overall verdict

| Area | Feasibility |
| --- | --- |
| React/Vite frontend | Feasible |
| Free initial hosting | Feasible |
| PostgreSQL knowledge architecture | Feasible |
| Advanced keyword and fuzzy search | Feasible |
| Content versioning | Feasible |
| Resource management | Feasible |
| Content ingestion | Feasible with a manual-first implementation |
| Authentication | Feasible, with custom SMTP for public registration |
| AI-assisted content | Feasible, but free hosted usage is not guaranteed |
| Browser-based utilities | Feasible |
| External cybersecurity tool directory | Feasible |
| PWA offline access | Feasible |
| Reliable public production at ₹0 | Not a responsible commitment |

The system can begin at ₹0, but availability, backup and usage requirements must be reconsidered before a public production launch.

2. Hosting Feasibility

2.1 Provider comparison

| Provider | Strengths | Constraints | Decision |
| --- | --- | --- | --- |
| Cloudflare Pages | Static frontend hosting, CDN, SPA support | Build and platform limits | Recommended |
| Vercel Hobby | Excellent React deployment experience | Restricted to personal and non-commercial use | Development alternative |
| Render | Straightforward backend deployment | Free services have restrictions; free PostgreSQL expires | Not recommended as core database |
| GitHub Pages | Simple static hosting | Not a complete application backend | Documentation only |

2.2 Cloudflare Pages

Cloudflare Pages is suitable for deploying the Vite production build.

Relevant current Free plan limits include:

- 500 builds per month.

- One concurrent build.

- 20-minute build timeout.

- Deployment retention rules.

The application can use the pages.dev subdomain initially, avoiding the need to purchase a domain during development.

Cloudflare Workers can support lightweight server-side tasks later. The current Free Workers plan has a 100,000-request daily limit, 10 ms CPU time and 128 MB memory. These limits are relevant if we choose to run additional application logic through Workers.

Sources:

- https://developers.cloudflare.com/pages/platform/limits/

- https://developers.cloudflare.com/workers/platform/limits/

- https://developers.cloudflare.com/pages/configuration/serving-pages/

2.3 Vercel consideration

Vercel Hobby remains a technically capable frontend hosting option. However, its terms restrict Hobby usage to personal or non-commercial use.

Since CyberNexus may eventually become a public product, Cloudflare Pages is a better default.

Sources:

- https://vercel.com/docs/plans/hobby

- https://vercel.com/legal/terms

Hosting decision

Use Cloudflare Pages for the frontend and GitHub for source control.

Do not introduce a separate Node.js hosting service until the application requires long-running processing or dedicated workers.

3. Database Feasibility

CyberNexus requires recursive hierarchies, many-to-many relationships, resource references, historical versions, permissions and user-specific learning data.

A relational database is the best fit.

3.1 Database provider comparison

| Provider | Relevant Free plan capabilities | Constraints |
| --- | --- | --- |
| Supabase PostgreSQL | 500 MB database, 1 GB file storage, 5 GB egress | Projects can pause after inactivity; no automatic Free plan backups |
| Neon PostgreSQL | 1 GB storage per Free project and usage-based compute allowance | Authentication and storage require separate services |
| Cloudflare D1 | SQLite database with a 500 MB Free plan limit | Different database engine and SQL behaviour |
| Firebase Firestore | Generous document-oriented Free quotas | Less natural for recursive relationships and relational versioning |

Sources:

- https://supabase.com/pricing

- https://neon.com/pricing

- https://developers.cloudflare.com/d1/platform/limits/

- https://firebase.google.com/docs/firestore/quotas

3.2 Recommended database: Supabase PostgreSQL

Supabase provides:

- Managed PostgreSQL.

- Email/password authentication.

- Storage.

- Database APIs.

- Row-Level Security.

- Edge Functions.

- PostgreSQL extensions.

Its Free plan currently includes 500 MB of database storage, 1 GB file storage and 5 GB egress. Free projects can pause after one week of sufficiently low database activity. Automatic database backups and point-in-time recovery are not included in the Free plan.

Sources:

- https://supabase.com/pricing

- https://supabase.com/docs/guides/platform/free-project-pausing

- https://supabase.com/docs/guides/platform/compute-and-disk

These constraints are acceptable for a personal development environment, provided exports and restoration tests are performed regularly.

3.3 Recursive knowledge architecture

Do not create a fixed hierarchy using columns such as:

domain → subdomain → topic → subtopic.

Use canonical concept records and relationship records.

Recommended entities:

| Table | Purpose |
| --- | --- |
| concepts | Canonical identity of a concept |
| concept_edges | Parent-child and cross-concept relationships |
| concept_pages | Current published concept content |
| content_revisions | Immutable historical content |
| resources | Canonical resource records |
| resource_revisions | Resource metadata changes |
| concept_resources | Resource-to-concept relationships |
| resource_verifications | Link and quality verification history |
| content_reviews | Review and approval history |
| ingestion_jobs | Import pipeline status |
| ingestion_sources | Source provenance and submitted URLs |
| learning_paths | Curated learning sequences |
| learning_path_items | Concepts in learning paths |
| user_progress | Per-user concept progress |
| study_sessions | Actual study time |
| learning_estimates | Estimated time per concept |
| learning_targets | Weekly and monthly targets |
| user_notes | Personal notes |
| bookmarks | Saved concepts and resources |
| tool_catalog | External tool directory |

A concept should have one canonical identity even if multiple domains reference it.

Relationships should be explicitly typed:

- contains

- prerequisite

- related_to

- implements

- used_in

The contains hierarchy must be acyclic. Recursive PostgreSQL queries can retrieve paths at arbitrary depth.

A closure table can be introduced later if measured query performance requires it.

4. Search Feasibility and Recommended Architecture

4.1 Final recommendation

Use:

PostgreSQL Full-Text Search + GIN indexes + pg_trgm + a provider-independent SearchProvider abstraction.

Do not introduce Elasticsearch, OpenSearch or Typesense at the initial stage.

This recommendation satisfies the current product requirements while avoiding another hosted service, operational burden and synchronization architecture.

PostgreSQL already supports document parsing, query parsing, ranking, highlighting and indexed full-text search. GIN is its preferred general-purpose index for text search. The pg_trgm extension provides trigram-based similarity matching and index support for fuzzy text searches.

Official documentation:

- https://www.postgresql.org/docs/18/textsearch-controls.html

- https://www.postgresql.org/docs/18/textsearch-indexes.html

- https://www.postgresql.org/docs/18/pgtrgm.html

- https://supabase.com/docs/guides/database/full-text-search

4.2 Search problems to solve

A search system for CyberNexus must do more than find exact title matches.

It must support:

- Exact concept names.

- Partial titles.

- Acronyms and aliases.

- Common spelling mistakes.

- Full-text explanation search.

- Search across concepts, resources, tools and labs.

- Domain and difficulty filters.

- Resource type and pricing filters.

- Useful result ranking.

- Search suggestions and no-result handling.

Examples:

| User query | Expected result |
| --- | --- |
| SQL Injection | SQL Injection concept and related resources |
| sql injction | SQL Injection through typo-tolerant matching |
| BOLA | Broken Object Level Authorization and its aliases |
| Metasploit | Concept pages, official tool entry and relevant resources |
| Linux memory management | Relevant Linux and operating-system concepts |
| CVE-2026-XXXX | Exact matching vulnerability record, if present |

4.3 Proposed search architecture

Create a denormalised search projection called search_documents.

It should contain:

- entity_type

- entity_id

- title

- slug

- aliases

- summary

- body

- domain_ids

- difficulty

- resource_type

- access_type

- publication_status

- updated_at

- search_vector

The original concept, resource and tool tables remain the canonical source of truth. The search projection is rebuildable and must not become the primary content database.

4.4 Full-text search implementation

Generate a tsvector from searchable fields.

Use weighted fields:

| Field | Weight | Reason |
| --- | --- | --- |
| Title and slug | A | Highest priority |
| Aliases | B | Important for terminology matching |
| Summary | C | Strong contextual signal |
| Main explanation | D | Broad contextual matching |

Use a GIN index over the search vector.

For user-entered queries, use safe query parsing such as websearch_to_tsquery, rather than exposing raw database query syntax.

Use PostgreSQL ranking functions to sort the results, with additional application-specific boosts for exact titles and aliases.

4.5 Typo tolerance using pg_trgm

Enable PostgreSQL's pg_trgm extension.

Use trigram indexes for:

- Titles.

- Slugs.

- Aliases.

Use fuzzy matching as a fallback when full-text results are weak or empty.

Avoid fuzzy matching the entire explanation body initially. This can create noisy results and unnecessary database work.

Short queries need special handling: fuzzy search should not be relied on for one- or two-character inputs.

4.6 Search improvements beyond full-text and fuzzy matching

The initial search should also provide:

Alias and synonym management

Maintain curated alternative names and acronyms for each concept.

Examples:

- BOLA → Broken Object Level Authorization.

- IDOR → Insecure Direct Object Reference.

- XSS → Cross-Site Scripting.

Do not merge distinct technical concepts merely because they are frequently used interchangeably.

Filters

Support filters such as:

- Domain.

- Concept type.

- Difficulty.

- Resource type.

- Free or paid.

- Tool category.

- Content status for authorised administrators.

- Publication or update date.

Search suggestions

Offer matching concepts, aliases and tools as the user types. Do not call AI just to provide basic suggestions.

Result presentation

Display:

- Result title.

- Result type.

- Domain path or breadcrumb.

- Short relevant snippet.

- Match explanation where useful.

- Difficulty or resource metadata.

- Direct destination link.

Search state

Preserve filters, query and pagination in URL parameters where practical.

4.7 Search abstraction

Do not make UI components depend on PostgreSQL-specific functions.

Define a provider contract such as:

SearchProvider

Responsibilities:

- search(query, filters, pagination)

- suggest(query)

- getFilters()

- getSearchHealth()

The initial implementation will be PostgresSearchProvider.

The rest of the application should consume a stable search result structure.

This allows future additions such as:

- Vector/semantic retrieval.

- A dedicated search service.

- A hybrid keyword and semantic engine.

- Search-specific caching.

without rewriting the search UI or all application modules.

4.8 Why not use Elasticsearch, OpenSearch or Typesense now?

They add:

- Additional infrastructure.

- Deployment and monitoring.

- Data synchronisation.

- Index rebuild and recovery processes.

- More security configuration.

- Additional operating cost or free-tier dependency.

The current dataset and usage do not justify those responsibilities.

4.9 Future migration criteria

Reconsider a dedicated search engine only when measured evidence shows one or more of these conditions:

- PostgreSQL search latency consistently violates the agreed performance target after query and index optimisation.

- Search load materially affects core database performance.

- The application requires advanced relevance tuning or search capabilities that PostgreSQL cannot provide economically.

- Search traffic needs to scale independently from transactional database traffic.

- Operational testing demonstrates that a specialised engine materially improves user experience.

Do not migrate based merely on the number of concepts stored.

4.10 Search acceptance targets

Initial targets to validate during testing:

- Search results appear within one second for ordinary queries under the defined test environment.

- Database search latency target: under 500 ms at the 95th percentile on a representative 10,000-document test dataset.

- Exact title and slug matches rank above broad body matches.

- Common spelling mistakes are handled for sufficiently long queries.

- Filters can be combined without losing relevance ranking.

- Unpublished content is never returned to ordinary users.

- Search is useful without AI or an external search service.

These are engineering targets, not performance guarantees.

5. Content Versioning Feasibility

Content versioning should be implemented in PostgreSQL.

5.1 Proposed model

Separate stable concept identity from the content revision.

A concept_pages record represents the current page identity.

A content_revisions record stores each revision as an immutable snapshot.

A page should contain:

- Current published revision reference.

- Current draft revision reference, where applicable.

- Publication status.

- Creation and update timestamps.

A revision should contain:

- Revision ID.

- Parent page ID.

- Version number.

- Title.

- Short description.

- Full content.

- Source references.

- Author.

- Change summary.

- Creation timestamp.

- Review status.

5.2 Required behaviour

- Every meaningful edit creates a new revision.

- Published revisions cannot be silently overwritten.

- Draft edits do not change public content.

- Reviewers can compare revisions.

- Reviewers can approve or reject revisions.

- A previous revision can be restored.

- Restoring a revision creates a new version rather than deleting the intervening history.

- Publication and rollback actions are recorded in an audit log.

This provides accountability without requiring a separate Git repository for every content page.

5.3 Feasibility verdict

Fully feasible using PostgreSQL transactions and immutable revision records.

6. Resource Management Feasibility

Resources must be first-class records, not just URLs embedded in topic explanations.

6.1 Resource types

- Official documentation.

- Tutorials.

- Courses.

- Videos.

- Books and chapters.

- Research papers and DOI records.

- Interactive labs.

- GitHub repositories.

- CVEs and security advisories.

- Standards and RFCs.

- Technical articles.

- Tool documentation.

6.2 Resource metadata

Each resource should support:

- Canonical title.

- URL and canonical URL.

- Description.

- Resource type.

- Publisher or author.

- Language.

- Difficulty.

- Free or paid classification.

- Estimated duration.

- Publication date.

- License or access notes.

- Related concepts.

- Verification status.

- Last verified timestamp.

- Content provenance.

- Resource revision history.

6.3 Verification workflow

Resource states:

- Unverified.

- Verified.

- Needs Review.

- Broken.

- Archived.

The system should detect duplicate URLs, preserve verification history and support manual correction.

Do not claim that a resource is verified simply because its server responds successfully. Link availability and content quality are separate checks.

6.4 Feasibility verdict

Feasible using normal relational tables, a resource-to-concept junction table and an audit/verification history.

7. Content Ingestion Pipeline Feasibility

The content ingestion system should reduce manual work without allowing unreviewed material into the published knowledge base.

7.1 Proposed pipeline

Submission → Validation → Source capture → Metadata extraction → Normalisation → Duplicate detection → Concept mapping → Draft generation → Review → Publication

Each stage should have a recorded status.

7.2 Initial ingestion methods

- Manual entry.

- URL submission.

- Structured CSV import.

- Structured JSON import.

- Admin-authorised document upload.

The first version should prioritise reliable manual and structured ingestion. Large-scale web crawling should not be part of the MVP.

7.3 Processing stages

1. Submission

An authorised user submits a URL, resource record or supported file.

2. Validation

Check allowed source types, URL structure, permissions, file type and size.

3. Source capture

Record the exact URL, source title, submitted time and contributor.

4. Metadata extraction

Extract available titles, authors, dates and descriptions.

5. Normalisation

Standardise URL forms, metadata and resource categories.

6. Duplicate detection

Compare canonical URLs, identifiers, DOI values and titles.

7. Concept mapping

Suggest existing concepts that the resource may support. An authorised curator confirms the mapping.

8. Draft creation

Create a draft resource or content proposal. AI may assist but does not approve.

9. Human review

A reviewer checks relevance, accuracy, duplication, source authority and rights.

10. Publication

Only approved content becomes publicly searchable.

7.4 Ingestion security

The pipeline must protect against:

- Server-side request forgery.

- Malicious files.

- Decompression bombs.

- Untrusted document parsers.

- Unsafe HTML.

- Excessive resource consumption.

- Copyright and source-usage violations.

Do not fetch arbitrary user-submitted URLs from a privileged backend.

Start with trusted sources or a controlled allowlist. File processing should be tightly restricted and isolated if it is later expanded.

7.5 Queue and worker strategy

A dedicated distributed queue is not required initially.

Store ingestion job states in PostgreSQL and process small tasks through controlled backend functions.

For large ingestion volumes, introduce a separate worker and queue service after measured demand justifies it.

Supabase Edge Functions currently have a 256 MB memory limit, a 2-second CPU limit and a 150-second Free plan wall-clock limit. This makes them unsuitable for large-scale crawling or heavy document processing.

Source:
https://supabase.com/docs/guides/functions/limits

7.6 Feasibility verdict

Feasible as a manual-first, review-controlled pipeline. Fully automated crawling and large document processing should be deferred.

8. AI Feasibility

AI remains optional.

The knowledge base, search, resource library, tracker and basic tools must work when all AI providers are unavailable.

8.1 Provider comparison

| Provider | Use case | Main limitation |
| --- | --- | --- |
| Ollama | Local inference and private experimentation | Depends on local hardware |
| Gemini API | Hosted development assistance | Free-tier quotas and data-use terms |
| Groq | Hosted inference experiments | Model-specific limits and pricing |
| OpenRouter | Provider and model experimentation | Free model quotas and availability |
| WebLLM | Browser-side inference | WebGPU and device requirements |

Sources:

- https://ollama.com/library

- https://ai.google.dev/gemini-api/docs/pricing

- https://console.groq.com/docs/rate-limits

- https://openrouter.ai/collections/free-models

- https://github.com/mlc-ai/web-llm

8.2 AI architecture

Create an AIProvider abstraction with separate provider adapters.

AI functionality may include:

- Explanation assistance.

- Concept summaries.

- Resource recommendations.

- Learning-path assistance.

- Search assistance.

- Question answering against published knowledge.

8.3 AI content governance

- Generate or modify content.

- Retrieve supporting sources.

- Save a draft.

- Attach provenance and source references.

- Submit to an authorised reviewer.

- Approve or reject.

- Publish only after approval.

The free hosted AI tier must not receive confidential data, secrets or private user notes without a reviewed data-use decision.

Ollama remains the preferred local experimentation option. It should not be required for the public application.

9. Practical Toolkit Feasibility

Use three execution categories.

9.1 Browser-based built-in utilities

Suitable initial utilities:

| Category | Utilities |
| --- | --- |
| Networking | Subnet/CIDR calculator, IP converter, port reference |
| Cryptography | Hash generator, Base64 encoder/decoder, HMAC calculator |
| Web security | URL encoder/decoder, HTML entity encoder, JSON formatter |
| Authentication | JWT decoder, password entropy estimator |
| Programming | Regex tester, ASCII converter, SQL learning playground |
| File analysis | File signature analyser |
| HTTP | Pasted-response header analyser |

These utilities should use browser capabilities wherever practical.

For example, a JWT decoder must clearly state that decoding a token is not the same as verifying its signature.

9.2 External tool directory

| Area | Examples |
| --- | --- |
| Web security | Burp Suite, OWASP ZAP |
| Networking | Nmap, Wireshark, Netcat |
| Reverse engineering | Ghidra, GDB, IDA Free |
| Forensics | Autopsy, Volatility |
| Malware analysis | YARA, REMnux |
| IoT | Binwalk, OpenOCD |
| Wireless | Aircrack-ng, Kismet |
| Cloud | Prowler, ScoutSuite |
| Containers | Trivy, Checkov |
| Active Directory | BloodHound, Impacket |
| Mobile | JADX, Frida, MobSF |
| Cryptography | OpenSSL, CyberChef |

Each tool record must include official website, official documentation, installation instructions, usage examples, related concepts and direct learning resources.

9.3 Local and authorised lab execution

Security tools that need network access, operating-system privileges, hardware access or specialised environments should run locally or in authorised labs.

CyberNexus should not become a public unrestricted scanning service.

10. Security and Privacy Feasibility

Security controls must be part of the base architecture, not a later enhancement.

10.1 Authentication and authorisation

- Email/password authentication.

- Secure password reset and verification email delivery.

- Role-based access control.

- Separate learner, editor, reviewer and administrator privileges.

- Server/database-enforced permissions.

- Row-Level Security on exposed tables.

- No reliance on frontend-only role checks.

10.2 Data protection

- HTTPS for all hosted application communication.

- Secrets stored only in protected server-side settings.

- Private storage for private documents.

- Signed access URLs where required.

- Data minimisation.

- Clear separation between public knowledge and private user data.

- Regular backups and restoration exercises.

10.3 Application security

- Sanitise rendered Markdown.

- Prevent stored and reflected XSS.

- Validate all imported structured data.

- Apply CSRF protections appropriate to the authentication architecture.

- Add rate limiting to sensitive operations.

- Protect server-side URL fetching against SSRF.

- Apply upload size, extension and file-signature checks.

- Avoid arbitrary server-side code execution.

- Apply Content Security Policy where practical.

- Review dependencies for known vulnerabilities.

10.4 Audit logging

Record security-sensitive events:

- Authentication and account changes.

- Role and privilege changes.

- Content publication and rollback.

- Resource verification.

- Import and export operations.

- Administrator actions.

- Ingestion failures and suspicious activity.

Do not store passwords, access tokens, API keys or other secrets in logs.

10.5 Security baseline

Use OWASP ASVS 5.0.0 as the application-security verification reference and NIST SSDF as a secure-development reference.

Official references:

- https://asvs.owasp.org/

- https://csrc.nist.gov/pubs/sp/800/218/final

- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html

- https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html

- https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html

- https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html

11. Offline Feasibility

Use a Progressive Web App with selective caching.

Capabilities:

- Cache application shell and essential assets.

- Save selected published knowledge pages.

- Store offline copies in IndexedDB.

- Display saved content without a network connection.

- Synchronise eligible changes after reconnection.

Do not cache the entire knowledge base automatically.

Private notes and other personal data require separate caching and synchronisation rules.

12. Revised Technical Architecture

Frontend

- React.

- TypeScript.

- Vite.

- Tailwind CSS.

- shadcn/ui.

- React Router.

- TanStack Query.

- React Flow.

- Zod.

- React Markdown with safe sanitisation.

Backend services

- Supabase Auth.

- Supabase PostgreSQL.

- Supabase Storage.

- Supabase Edge Functions.

Search

- PostgreSQL Full-Text Search.

- GIN indexes.

- pg_trgm indexes.

- Alias and synonym records.

- SearchProvider abstraction.

- Rebuildable search projection.

Content systems

- Immutable content revision records.

- Dedicated resource repository.

- Resource verification history.

- Manual-first ingestion pipeline.

- Human review and publication workflow.

AI

- AIProvider abstraction.

- Ollama local adapter.

- Optional hosted providers.

- Draft-only AI content generation.

Deployment

- GitHub.

- Cloudflare Pages.

- Supabase.

Testing

- Vitest.

- React Testing Library.

- Playwright.

- Database integration tests.

- RLS policy tests.

- Security verification against the defined ASVS baseline.

13. Cost Feasibility

13.1 Initial personal development

| Component | Initial expected cost |
| --- | --- |
| GitHub source repository | ₹0 |
| Cloudflare Pages | ₹0 |
| Supabase Free | ₹0 |
| React and open-source packages | ₹0 |
| PostgreSQL search features | ₹0 additional service cost |
| Local Ollama | ₹0 software cost |
| Browser utilities | ₹0 additional hosting cost |
| External tool directory | ₹0 |
| PWA implementation | ₹0 additional platform cost |
| Resend Free, subject to sender setup | ₹0 |

Target: ₹0 for initial development, subject to service quotas and free-plan eligibility.

13.2 Email delivery

Supabase's default email service is limited to authorised organisation addresses and currently two emails per hour. It is not suitable for normal public registration.

A custom SMTP service is required before public signup.

Resend's published Free plan currently provides 3,000 emails per month and 100 emails per day. This may be adequate for an early project, subject to sender/domain verification and provider terms.

Sources:

- https://supabase.com/docs/guides/auth/auth-smtp

- https://resend.com/pricing

13.3 Future costs

Likely expenses include:

- Custom domain.

- Managed database upgrade.

- Reliable backups.

- Higher storage and bandwidth.

- Email delivery beyond free quotas.

- Paid AI inference, if required.

- Dedicated processing infrastructure.

The public launch must include a realistic operating budget rather than assume that every service will remain free.

14. Risk Register

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Supabase free-tier limits | High | Monitor usage and plan upgrade thresholds |
| No automatic Free backups | High | Scheduled exports and restore testing |
| Email registration failure | High | Configure custom SMTP before public launch |
| Search performance degradation | Medium | Indexing, query profiling and search abstraction |
| Search false positives | Medium | Curated aliases, ranking and threshold tuning |
| Duplicate resources | Medium | Canonical URL and identifier checks |
| Incorrect content publication | High | Immutable versions and mandatory review |
| Unsafe ingestion URL | Critical | Allowlisted sources and SSRF controls |
| Malicious file processing | Critical | Restrictive file handling and isolated processing |
| AI misinformation | High | Sources, draft status and human approval |
| Offline sync conflict | Medium | Versioned updates and conflict rules |
| Public service quota exhaustion | High | Usage monitoring and graceful degradation |

15. Final Decision Register

| ID | Decision | Recommendation |
| --- | --- | --- |
| FS-01 | Frontend | React + TypeScript + Vite |
| FS-02 | Frontend hosting | Cloudflare Pages |
| FS-03 | Database | Supabase PostgreSQL |
| FS-04 | Authentication | Supabase Auth, email/password |
| FS-05 | Email delivery | Custom SMTP before public signup |
| FS-06 | Backend | Supabase Edge Functions initially |
| FS-07 | Search | PostgreSQL FTS + pg_trgm |
| FS-08 | Search abstraction | SearchProvider |
| FS-09 | Search engine migration | Defer dedicated search service |
| FS-10 | Knowledge architecture | Canonical concepts + recursive graph |
| FS-11 | Content versioning | Immutable revisions + rollback |
| FS-12 | Resource management | Dedicated resource repository |
| FS-13 | Content ingestion | Manual-first staged pipeline |
| FS-14 | Content publication | Mandatory human review |
| FS-15 | Security | RLS + RBAC + audit logging + secure ingestion |
| FS-16 | AI | Provider-independent adapter |
| FS-17 | Local AI | Optional Ollama |
| FS-18 | Practical tools | Browser utilities + external directory + local labs |
| FS-19 | Offline | PWA + selective IndexedDB caching |
| FS-20 | Testing | Vitest + Playwright + database security tests |

16. SRS Change and Traceability Note

SRS v1.0 remains the approved Phase 1 baseline.

This revised feasibility study and the accompanying PRD refine several requirements and introduce more explicit requirements for ingestion and resource verification.

Before implementation, these refinements must be mapped to the SRS through a controlled revision or requirements traceability update.

The main additions to track are:

- More detailed search behaviour and acceptance criteria.

- Immutable revision history and rollback.

- A dedicated resource verification and lifecycle system.

- A staged ingestion pipeline.

- Security controls for URL ingestion, file processing, permissions and audit logging.

17. Final Feasibility Verdict

CyberNexus is feasible with the proposed architecture and ₹0 initial development target.

The recommended implementation avoids unnecessary infrastructure while retaining a path to public release.

The most important architectural decision is to keep the PostgreSQL database as the canonical knowledge source, use a replaceable search provider interface, and keep AI, ingestion and tool execution behind controlled service boundaries.
