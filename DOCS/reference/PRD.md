CyberNexus — Product Requirements Document (PRD)

Document ID: CNX-PRD-001
Version: 1.0
Date: December 2, 2026
Status: Final Draft — Pending Owner Approval
Related document: CyberNexus SRS v1.0
Related study: CyberNexus Feasibility Study v1.1

1. Product Overview

1.1 Product name

CyberNexus

1.2 Product description

CyberNexus is a comprehensive technology and cybersecurity learning environment that combines a deeply structured knowledge encyclopedia, curated learning resources, practical cybersecurity tools, hands-on learning references, AI-assisted learning and personal progress management.

It is designed to connect technical concepts across disciplines rather than present cybersecurity as an isolated subject.

A learner should be able to start with a broad area such as Computer Science and progressively explore Operating Systems, Linux, Linux Internals, Memory Management, Virtual Memory, Paging, Page Tables and individual implementation details.

The product must allow navigation across related concepts and disciplines without duplicating the canonical explanation of a concept.

CyberNexus is not intended to be just another collection of courses or a list of tools. It should become a structured knowledge system that connects:

- Concepts.

- Explanations.

- Prerequisites.

- Resources.

- Tools.

- Labs.

- Projects.

- Learning paths.

- Practical exercises.

- Personal learning progress.

1.3 Product vision

Build a structured, continuously expandable technology knowledge platform where users can understand how technologies work, how they connect, how they fail and how they can be secured.

The platform should support both beginners and advanced learners, from foundational computer science through specialised research topics.

1.4 Product principles

- Depth over superficial breadth: Topics should be explained at meaningful technical depth.

- Connected knowledge: Concepts should link to prerequisites, related disciplines and practical applications.

- One canonical concept: A concept should not be duplicated merely because it belongs to several domains.

- Sources matter: Learning resources must be traceable and directly relevant.

- Human-controlled publication: AI-generated content must not be published automatically.

- Useful without AI: Core learning and search functionality must operate without AI.

- Practical learning: Concepts should connect to tools, exercises, labs and projects.

- Personal progress: Learning plans and actual study behaviour should be measurable.

- Security by design: Application permissions, ingestion, storage and execution must be controlled.

- Expandable architecture: New domains, resources and search capabilities must not require a frontend rewrite.

2. Problem Statement

Cybersecurity learners currently use separate resources for:

- Understanding theoretical concepts.

- Finding official documentation.

- Following structured learning paths.

- Learning practical tools.

- Finding labs and projects.

- Tracking study hours.

- Managing notes and bookmarks.

- Understanding prerequisite relationships.

- Discovering advanced research areas.

This creates several problems:

- Knowledge becomes fragmented across websites.

- Learning paths often hide the relationships between concepts.

- Search results can return broad or irrelevant resources.

- Beginners may not know what they should study before advanced topics.

- Resource links become outdated or difficult to verify.

- Learning progress is often measured only by course completion rather than actual effort and concept coverage.

- Technical topics are frequently described without connecting them to the systems in which they operate.

- Important resources may be duplicated across several topic pages.

- AI-generated explanations can lack reliable source provenance.

- Learners may collect many tools without understanding the underlying technology.

CyberNexus aims to organise these activities into one connected platform.

3. Target Users

3.1 Primary user: Individual learner

A student or self-learner who wants to build deep knowledge in computer science, cybersecurity and related technologies.

Needs:

- Structured technical knowledge.

- Clear explanations.

- Prerequisites and learning paths.

- Direct learning resources.

- Practical examples.

- A personal study tracker.

- Notes and bookmarks.

3.2 Advanced learner and researcher

A user studying areas such as:

- Reverse engineering.

- Exploit development.

- Hardware security.

- Cryptography.

- Post-quantum cryptography.

- AI security.

- Malware research.

- IoT and embedded systems.

Needs:

- Detailed concept relationships.

- Research papers and technical references.

- Standards and specifications.

- Advanced tool references.

- Cross-domain discovery.

3.3 Content curator

A user responsible for maintaining the knowledge base and resource library.

Needs:

- Add and edit concepts.

- Manage relationships.

- Import resources.

- Verify links.

- Manage content revisions.

- Review drafts.

- Track missing information.

3.4 Reviewer and administrator

A user responsible for publication quality, platform settings and access controls.

Needs:

- Review queues.

- Revision comparisons.

- Approve/reject workflows.

- Resource verification.

- User and role management.

- Audit records.

- Import/export controls.

Initially, the platform can be used by one owner. Roles should nevertheless be designed so that multi-user access can be introduced without redesigning the whole system.

4. Product Goals

The initial product should:

- Provide a recursively expandable technology knowledge hierarchy.

- Give every meaningful concept its own learning page.

- Connect concepts using typed relationships.

- Maintain one canonical record per concept.

- Store resources independently from concept pages.

- Provide a searchable resource directory.

- Support reliable content updates and revision rollback.

- Provide controlled content ingestion.

- Make published content source-traceable.

- Provide a practical toolkit and external tool directory.

- Offer structured learning paths.

- Track estimated and actual learning effort.

- Provide weekly and monthly study targets.

- Support optional AI assistance.

- Offer selective offline access.

- Maintain application security and content governance.

5. Non-Goals

The initial release will not attempt to:

- Replace every existing learning platform.

- Host every external course or video.

- Reproduce entire copyrighted books and courses.

- Run unrestricted Nmap scans, vulnerability scans or arbitrary commands on public servers.

- Execute arbitrary user-supplied code on shared application hosting.

- Provide a complete malware sandbox.

- Provide a production penetration-testing platform.

- Depend on a hosted AI model for ordinary knowledge access.

- Crawl the entire internet automatically.

- Run a dedicated distributed search cluster before search demand justifies it.

- Support every domain's complete knowledge base at launch.

CyberNexus should link to external resources where appropriate rather than republishing material without permission.

6. Knowledge Universe

6.1 Initial top-level domains

The initial taxonomy should contain these expandable domains:

- Computer Science Fundamentals.

- Computer Architecture.

- Operating Systems Internals.

- Networking and Network Security.

- Web and API Security.

- Application Security Engineering.

- Cloud and Container Security.

- Identity and Access Security.

- Offensive Security and Red Teaming.

- Defensive Security and Blue Teaming.

- Malware Analysis and Reverse Engineering.

- Exploit Development.

- Vulnerability Research.

- IoT and Embedded Systems Security.

- Hardware and Silicon Security.

- Wireless and RF Security.

- Mobile Security.

- Automotive Security.

- Industrial and OT Security.

- Cryptography and Post-Quantum Cryptography.

- Digital Forensics and Incident Response.

- Threat Intelligence and OSINT.

- AI and Machine Learning Security.

- Blockchain and Web3 Security.

- Governance, Risk and Compliance.

- Electronics and Electrical Engineering.

- Programming and Software Engineering.

- Mathematics for Cybersecurity.

- Quantum Computing and Quantum Security.

- Emerging Technology and Specialised Security.

This is an initial taxonomy, not a closed list.

New top-level domains must be addable through the content-management system.

6.2 Unlimited recursive hierarchy

The knowledge system must support arbitrary depth.

Example:

Computer Science → Operating Systems → Linux → Linux Kernel → Memory Management → Virtual Memory → Paging → Page Tables → Multi-level Page Tables → Page Table Entries → Page Table Permissions

Another example:

Application Security → Web Application Security → Injection Vulnerabilities → SQL Injection → SQL Injection Techniques → Error-based SQL Injection

The system must not impose a fixed number of nesting levels.

6.3 Concept pages

Every meaningful concept should have an independent page.

A concept page should support:

- Title.

- Canonical slug.

- Short description.

- Detailed explanation.

- Technical mechanism and internals.

- Architecture or workflow where useful.

- Examples.

- Use cases.

- Attack and defence considerations where relevant.

- Common mistakes.

- Prerequisites.

- Related concepts.

- Practical exercises.

- Relevant tools.

- Learning resources.

- Source references.

- Difficulty.

- Estimated learning time.

- Content status.

- Version history.

Not every field must be mandatory for every concept type. The content model should support a completeness audit that identifies important omissions.

6.4 Cross-domain relationships

A concept may belong to several branches without being duplicated.

For example, cryptographic hashing can be relevant to:

- Cryptography.

- Password storage.

- Digital forensics.

- Blockchain.

- Malware analysis.

- File integrity verification.

The application should show both its primary hierarchy and its cross-domain relationships.

Relationship types should include:

- Contains.

- Prerequisite.

- Related to.

- Implements.

- Used in.

The parent-child hierarchy must remain free from cycles.

7. Feature Requirements

Priority definitions:

- P0: Required for the initial usable release.

- P1: Important for the first substantial expansion.

- P2: Future capability.

7.1 Knowledge management

Priority: P0

The application must allow authorised content managers to:

- Create a concept.

- Edit a concept.

- Archive a concept.

- Assign a concept to a parent.

- Add cross-domain links.

- Add prerequisites.

- Create child concepts at any depth.

- Add aliases and alternative names.

- Attach resources.

- Mark concepts as draft, under review, verified, published, needs updating or archived.

- Browse domain paths and breadcrumbs.

The system must prevent duplicate canonical concept identities where possible.

7.2 Concept learning pages

Priority: P0

Learners must be able to:

- Open a concept page.

- Read its explanation.

- Navigate to prerequisites.

- Explore related concepts.

- Open relevant resources.

- Follow a learning path.

- Save a bookmark.

- Write personal notes.

- Mark progress.

- Record time spent.

The interface should support deep technical content without making navigation confusing.

7.3 Knowledge graph exploration

Priority: P1

Users should be able to visualise concept relationships.

Capabilities:

- View parent-child hierarchy.

- View prerequisites.

- View related concepts.

- Expand selected graph regions.

- Navigate from graph nodes to concept pages.

- Filter by domain or relationship type.

A graph view should not replace the normal hierarchical browsing interface.

8. Dedicated Resource Management System

Priority: P0

Resources must be stored independently from concept pages.

One resource can be associated with multiple concepts. One concept can use multiple resources.

8.1 Supported resource categories

- Official documentation.

- Courses.

- Tutorials.

- Technical articles.

- Videos.

- Research papers and DOI records.

- Books and chapters.

- Interactive labs.

- GitHub repositories.

- CVE records and advisories.

- Standards and RFCs.

- Tool documentation.

8.2 Resource fields

Each resource should support:

| Field | Purpose |
| --- | --- |
| Title | Human-readable resource name |
| Canonical URL | Normalised source address |
| Publisher/author | Source identity |
| Description | Why the resource matters |
| Resource type | Documentation, paper, video, lab, etc. |
| Language | Content language |
| Difficulty | Beginner, intermediate, advanced |
| Cost | Free, paid, freemium or unknown |
| Duration | Estimated completion time |
| Publication date | Original publication date when available |
| License/access | Relevant usage and access notes |
| Verification state | Current quality and link status |
| Last verified | Most recent verification date |
| Provenance | How the resource entered the system |

8.3 Resource verification states

- Unverified.

- Verified.

- Needs Review.

- Broken.

- Archived.

A working HTTP response must not automatically mean that the resource is educationally relevant or trustworthy.

8.4 Resource management features

Authorised curators must be able to:

- Create and edit resource entries.

- Attach resources to concepts.

- Remove incorrect associations without deleting the canonical resource.

- Check for duplicate canonical URLs.

- Record verification history.

- Flag broken resources.

- Review metadata changes.

- Archive resources.

- Export resource records.

8.5 Resource recommendations

Resources may be recommended for a concept based on:

- Relevance.

- Source authority.

- Technical depth.

- Difficulty.

- Cost.

- Content freshness.

- Verification state.

The application must not invent resource links.

When no suitable resource is available, it should explicitly show that no verified resource is currently available.

9. Content Versioning System

Priority: P0

Content must be versioned independently of its publication status.

9.1 Revision behaviour

Every published content update must create a new immutable revision.

The system should preserve:

- Previous published content.

- Current draft.

- Author identity.

- Revision number.

- Creation date.

- Change summary.

- Review decision.

- Reviewer identity.

- Publication date.

9.2 Revision comparison

An authorised reviewer should be able to compare two versions.

The interface should identify:

- Added content.

- Removed content.

- Modified sections.

- Changed source references.

- Changed prerequisites.

- Changed resource associations.

9.3 Rollback

A reviewer may restore an earlier revision.

Rollback must:

- Preserve the existing revision history.

- Create a new revision based on the selected historical content.

- Submit it through the normal publication approval process.

- Record the rollback event.

9.4 Publication rules

- Draft revisions are not public.

- AI-generated revisions remain drafts.

- Unreviewed revisions must not silently replace published content.

- Only authorised reviewers can approve publication.

- Every publication must be traceable to a revision.

10. Content Ingestion Pipeline

Priority: P0 for manual ingestion; P1 for expanded automation.

The content ingestion pipeline provides a controlled route for adding external information and proposing new knowledge pages.

10.1 Ingestion sources

Initial supported inputs:

- Manually entered content.

- Submitted URLs.

- CSV files.

- Structured JSON.

- Admin-authorised document uploads.

Automated broad web crawling is not part of the initial MVP.

10.2 Ingestion workflow

Submit → Validate → Capture source → Extract metadata → Normalise → Detect duplicates → Map concepts → Create draft → Review → Publish

Every ingestion job must have a recorded status.

Suggested statuses:

- Submitted.

- Validating.

- Processing.

- Metadata Extracted.

- Duplicate Review.

- Awaiting Mapping.

- Draft Created.

- Awaiting Review.

- Approved.

- Rejected.

- Failed.

- Archived.

10.3 Source provenance

For every imported item, preserve:

- Original URL.

- Original source identity.

- Submission time.

- Submitted-by identity.

- Import method.

- Extracted metadata.

- Processing status.

- Review decision.

- Final published references.

10.4 Duplicate handling

Before creating a new concept or resource, check for:

- Existing canonical URL.

- Existing DOI or external identifier.

- Existing slug.

- Matching title.

- Matching aliases.

- Similar concept descriptions.

The system should suggest possible duplicates rather than deleting or merging records automatically.

10.5 AI-assisted ingestion

AI may:

- Suggest concept mappings.

- Extract key topics.

- Draft descriptions.

- Suggest prerequisites.

- Summarise source material.

- Identify potential duplicate concepts.

- Propose relevant resources.

AI must not publish imported material.

Every generated draft must retain its source references and be reviewed by an authorised person.

10.6 Ingestion restrictions

- Do not fetch arbitrary URLs from a privileged backend.

- Begin with approved source domains or a controlled submission process.

- Validate file type and size.

- Do not execute imported files.

- Do not automatically extract and publish copyrighted course or book content.

- Do not expose secrets or private application records to external AI providers.

- Restrict expensive processing and apply resource limits.

11. Search System

Priority: P0

11.1 Product objective

Search should help users find concepts, resources and tools by technical name, alternate terminology, partial wording and relevant explanation text.

A search for BOLA, for example, should discover the relevant canonical concept even when the page title uses the full technical phrase.

11.2 Initial technology

Use:

- PostgreSQL Full-Text Search.

- tsvector.

- GIN index.

- pg_trgm extension.

- Trigram similarity indexes.

- Alias and synonym records.

- Weighted result ranking.

- SearchProvider abstraction.

Do not introduce Elasticsearch, OpenSearch or Typesense initially.

11.3 Searchable entity types

- Knowledge concepts.

- Concept explanations.

- Learning resources.

- External tools.

- Labs and projects.

- Standards and advisories.

Private personal notes must not become publicly searchable.

11.4 Ranking behaviour

Search should prioritise:

- Exact identifier or slug.

- Exact title.

- Exact alias.

- Title similarity.

- Summary and description matches.

- Full explanation matches.

The user should not need to know the exact technical wording to discover a concept.

11.5 Search filters

Support relevant combinations of:

- Domain.

- Resource type.

- Difficulty.

- Tool category.

- Free or paid.

- Language.

- Publication status for authorised users.

- Date.

11.6 Search suggestions

Provide lightweight suggestions from:

- Titles.

- Aliases.

- Acronyms.

- Canonical concept names.

- Tool names.

Basic suggestions must not depend on AI.

11.7 Search results

Every result should provide:

- Title.

- Entity type.

- Relevant domain path.

- Snippet.

- Match context.

- Relevant metadata.

- Direct destination.

11.8 Search performance requirements

Initial targets:

- Visible search results within one second under the defined test environment.

- Database search p95 under 500 ms against a representative 10,000-document test dataset.

- Exact matches rank above broad text matches.

- Common spelling errors are handled for sufficiently long queries.

- Filters work together without breaking relevance.

- Only published content is visible to ordinary users.

11.9 Future search extensions

The SearchProvider interface should make it possible to introduce:

- Semantic search.

- Vector search.

- Hybrid keyword and semantic retrieval.

- External search infrastructure.

These capabilities should be introduced only when actual search quality or performance measurements justify them.

12. Practical Toolkit

Priority: P0 for basic browser utilities and directory; P1 for expanded features.

12.1 Built-in browser tools

Initial tools should include:

Networking

- Subnet/CIDR calculator.

- IP converter.

- Port reference.

Cryptography

- Hash generator.

- Base64 encoder/decoder.

- HMAC calculator.

Web security

- URL encoder/decoder.

- HTML entity encoder.

- JSON formatter.

- JWT decoder.

- Security header analyser for pasted response headers.

Programming and systems

- Regex tester.

- ASCII converter.

- Password entropy estimator.

- File signature analyser.

- SQL learning playground.

The JWT decoder must clearly distinguish decoding from signature verification.

Sensitive user inputs such as passwords and private keys should stay in the browser and must not be transmitted to the application.

12.2 External tool directory

Each tool entry must include:

- Name.

- Purpose.

- Category.

- Official website.

- Official documentation.

- Installation guidance.

- Common commands.

- Examples.

- Related concepts.

- Learning resources.

- Licence and availability information.

Tool entries must be directly linked to relevant concepts and resources.

12.3 Execution policy

Not every tool should run inside the browser.

The platform should distinguish:

- Browser utilities.

- Controlled backend services.

- External tools and local environments.

Active scanning and testing must be restricted to systems the user owns or is authorised to assess.

The initial product will not provide unrestricted public scanning or arbitrary server-side command execution.

13. Learning Paths and Practical Learning

Priority: P0

A learning path should connect concepts in a deliberate order.

Each path should support:

- Name.

- Description.

- Objective.

- Difficulty.

- Estimated duration.

- Prerequisites.

- Ordered concept list.

- Recommended resources.

- Practical exercises.

- Completion criteria.

A path should not be a static list only. It should use concept relationships and prerequisites to help learners understand why a topic comes next.

Examples of possible paths:

- Networking Fundamentals.

- Linux Internals.

- Web Application Security.

- Active Directory Security.

- Reverse Engineering.

- Cryptography and PQC.

- IoT and Firmware Security.

- Cloud Security.

- Malware Analysis.

14. Personal Learning and Progress Tracker

Priority: P0

The progress tracker must measure both planned learning effort and completed work.

14.1 Topic-level progress

Each concept may have:

- Estimated study hours.

- Actual study hours.

- Planned state.

- In progress state.

- Completed state.

- Paused state.

- Notes.

- Completion date.

14.2 Weekly targets

Users must be able to define:

- Weekly study-hour target.

- Weekly topic-completion target.

The dashboard should calculate:

- Planned hours.

- Actual hours.

- Remaining hours.

- Topics planned.

- Topics completed.

- Topics remaining.

- Progress against the weekly targets.

14.3 Monthly targets

Users must be able to define:

- Monthly study-hour target.

- Monthly topic-completion target.

The dashboard should show monthly performance separately from weekly performance.

14.4 Progress calculations

Time-based progress:

Actual study hours ÷ Planned study hours × 100

Topic completion:

Completed topics ÷ Planned topics × 100

These metrics must not be merged into one score.

14.5 Completion forecasting

The system should estimate expected completion dates based on:

- Remaining estimated hours.

- Available study hours.

- Weekly or monthly learning targets.

- Topic dependencies.

- Paused and delayed work.

Forecasts must be clearly labelled as estimates rather than guaranteed dates.

14.6 Dashboard

The dashboard should display:

- Planned hours.

- Actual hours.

- Weekly target and progress.

- Monthly target and progress.

- Planned topics.

- Completed topics.

- Remaining topics.

- Estimated completion dates.

- Delayed and paused concepts.

- Study history.

- Recent activity.

14.7 Personal learning records

Users must be able to:

- Add private notes.

- Bookmark concepts.

- Bookmark resources.

- Create personal learning lists.

- Record study sessions.

- Review their historical learning activity.

Private user records must be isolated from other users through database access policies.

15. AI Learning Assistant

Priority: P1

AI should assist the user but not replace the knowledge system.

15.1 Proposed capabilities

- Explain a concept at a requested level.

- Explain how two concepts are related.

- Generate practice questions.

- Suggest a learning sequence.

- Summarise published concept pages.

- Suggest possible resources.

- Assist with draft creation.

- Answer questions using retrieved knowledge pages.

15.2 Grounded responses

When answering from CyberNexus knowledge:

- Retrieve relevant published concept pages.

- Cite the relevant knowledge sources.

- Distinguish retrieved information from generated explanation.

- State when the knowledge base lacks a reliable answer.

- Avoid inventing resource URLs.

15.3 Provider independence

The AI service should use an AIProvider interface.

Possible implementations:

- Ollama.

- Gemini.

- Groq.

- OpenRouter.

- Future providers.

AI failure must not disable ordinary search, learning pages or progress tracking.

15.4 AI content governance

AI-generated knowledge is always a draft.

Publication requires review and explicit approval from an authorised reviewer.

16. Authentication and User Management

Priority: P0

Authentication should use email and password.

16.1 Authentication features

- User registration.

- Email verification.

- Login.

- Logout.

- Password reset.

- Password update.

- Session management.

Public registration must not be launched until custom email delivery is configured and tested.

16.2 Roles

Initial role model:

| Role | Permissions |
| --- | --- |
| Learner | Browse, search, track progress, notes and bookmarks |
| Editor | Create and edit drafts, manage concepts and resources |
| Reviewer | Review and approve drafts |
| Administrator | Manage users, roles, settings, content and platform operations |

An initial single-owner deployment may assign all administration capabilities to the owner. The permission model should still remain separate.

17. Administration and Content Governance

Priority: P0

The administration area must support:

- Domain management.

- Concept management.

- Relationship management.

- Resource management.

- Revision history.

- Draft review queues.

- Publication controls.

- Ingestion job monitoring.

- Resource verification.

- Import/export.

- User and role management.

- Audit log review.

- Content completeness reports.

17.1 Content states

- Draft.

- Under Review.

- Verified.

- Published.

- Needs Updating.

- Archived.

A content item should not be marked verified without a meaningful review process.

17.2 Completeness checks

The system should flag missing:

- Explanations.

- Prerequisites where applicable.

- Relevant source references.

- Resource associations.

- Difficulty.

- Practical exercises where applicable.

- Publication review.

- Verification dates.

A missing resource should be marked as unavailable rather than filled with a fabricated source.

18. Import and Export

Priority: P1

The platform should support structured JSON and CSV import/export.

18.1 Import validation

Before importing, validate:

- Required fields.

- Unique IDs.

- Parent references.

- Relationship references.

- Duplicate concepts.

- Duplicate resource URLs.

- Orphaned relationships.

- Invalid statuses.

- Unsupported values.

18.2 Import behaviour

The system must present a validation report before committing an import.

Failed records should be reported clearly.

Import should not silently overwrite published content.

18.3 Export

Provide export support for:

- Concepts.

- Hierarchies.

- Resources.

- Relationships.

- Learning paths.

- Personal learning records where appropriate.

- Content revision metadata.

Private user data must not be included in a general public content export.

19. Offline Access

Priority: P1

Selected knowledge pages should be accessible offline.

Capabilities:

- Installable PWA.

- Save selected pages.

- Cache essential assets.

- Browse previously saved content.

- Display offline status.

- Synchronise eligible user changes when online.

The application must not try to download the entire knowledge base automatically.

Offline editing and syncing must handle conflicting updates without silently discarding data.

20. Security and Privacy Requirements

Priority: P0

Security is a foundational product requirement.

The application must implement:

Authentication and access

- Secure email/password authentication.

- Server-side role enforcement.

- Row-Level Security.

- Least-privilege database permissions.

- Restricted administrative operations.

Data protection

- HTTPS.

- Server-side secret storage.

- Private storage buckets.

- Signed access URLs where needed.

- Private user learning records.

- Data minimisation.

Input and content security

- Input validation.

- Safe Markdown rendering.

- Output sanitisation.

- File type and size restrictions.

- Secure import validation.

- Protection against XSS and injection.

Ingestion security

- Controlled source domains.

- SSRF protection.

- Restricted outbound requests.

- No execution of uploaded files.

- Processing limits.

- Safe handling of untrusted documents.

Application monitoring

- Security-sensitive audit events.

- Authentication failure monitoring.

- Administrator action history.

- Content publication history.

- Import and ingestion failures.

- Dependency and code security checks.

Never write passwords, access tokens, API keys or private secrets into application logs.

The security verification baseline should reference OWASP ASVS 5.0.0.

21. User Experience Requirements

The application should have a consistent navigation system.

Suggested primary areas:

- Dashboard.

- Explore Knowledge.

- Search.

- Learning Paths.

- Toolkit.

- Resources.

- My Learning.

- Bookmarks.

- AI Assistant.

- Administration.

The navigation should distinguish between:

- Discovering a concept.

- Learning a concept.

- Finding resources.

- Practising with tools.

- Tracking personal progress.

21.1 Knowledge page layout

A concept page should contain:

- Breadcrumb navigation.

- Concept title.

- Short overview.

- Main explanation.

- Prerequisites.

- Related concepts.

- Resources.

- Tools.

- Practical examples.

- Exercises.

- Personal learning controls.

- Revision or update metadata where appropriate.

The page should be readable on desktop and mobile.

21.2 Search interface

Search should provide:

- Global search input.

- Suggestions.

- Filters.

- Result grouping by entity type.

- Relevance ranking.

- Clear empty states.

- Direct navigation to results.

Search must remain usable without AI.

22. Product Success Metrics

The initial product should measure whether users can find, understand and complete learning activities.

22.1 Knowledge quality

- Number of published concepts.

- Percentage of concepts with explanations.

- Percentage with relevant sources.

- Percentage with prerequisite mapping where applicable.

- Number of duplicate concepts detected.

- Number of pages requiring updates.

22.2 Resource quality

- Number of verified resources.

- Percentage of resources with complete metadata.

- Broken-resource rate.

- Duplicate resource rate.

- Average time since last verification.

22.3 Search quality

- Search result selection rate.

- Searches resulting in no results.

- Exact-match success.

- Typo-query success.

- Search latency p50 and p95.

- Filter usage.

- Search abandonment rate.

22.4 Learning engagement

- Actual study hours.

- Completed concepts.

- Learning target completion.

- Learning path completion.

- Weekly and monthly activity.

- Difference between estimated and actual study time.

22.5 Governance

- Draft review backlog.

- Average review time.

- AI-generated drafts awaiting approval.

- Failed ingestion jobs.

- Content publication and rollback counts.

These metrics should be used to improve product quality, not as a substitute for meaningful learning.

23. MVP Scope and Release Priorities

Release 0.1 — Personal foundation

P0

The first usable release should include:

- Authentication.

- Main dashboard.

- Knowledge hierarchy.

- Concept pages.

- Cross-domain relationships.

- Resource library.

- Content versioning.

- Search with full-text and typo-tolerant support.

- Basic ingestion workflow.

- Draft review and publication.

- Basic administrator controls.

- Learning tracker.

- Notes and bookmarks.

- Initial browser utilities.

- External tool directory.

- Security and permission controls.

The initial content population should focus on a manageable set of high-quality foundational topics rather than attempting to publish every domain at once.

Release 0.2 — Learning expansion

P1

- Learning paths.

- Knowledge graph.

- Advanced resource verification.

- Expanded ingestion.

- AI-assisted learning.

- AI draft generation.

- Offline saved pages.

- More practical utilities.

- Content coverage dashboard.

- Structured import/export.

Release 0.3 — Advanced platform

P2

- Improved semantic search.

- Advanced AI retrieval.

- More specialised practical environments.

- Expanded local tool integrations.

- More advanced analytics.

- Optional mobile application.

- Public contributor workflow.

- Scalable background processing.

24. Key User Journeys

Journey A — Learning a technical concept

- User opens Explore Knowledge.

- User selects a domain.

- User navigates into a subdomain.

- User selects a concept.

- User reads the explanation.

- User reviews prerequisites.

- User opens a relevant resource.

- User bookmarks the concept.

- User records a study session.

- User updates progress.

Journey B — Searching for a concept

- User enters a search query.

- System normalises the query.

- Full-text search finds exact and relevant terms.

- Fuzzy matching helps with likely spelling errors.

- The system ranks the results.

- User applies filters.

- User opens the selected concept, resource or tool.

Journey C — Adding a new resource

- Curator submits a URL or resource record.

- System validates the input.

- System checks duplicates.

- Metadata is extracted or entered.

- Curator maps the resource to concepts.

- Resource is saved as unverified.

- Reviewer verifies it.

- Resource is published and becomes searchable.

Journey D — Updating a concept

- Editor opens a published concept.

- Editor creates a new revision.

- Editor modifies the explanation.

- System stores the draft separately.

- Reviewer compares revisions.

- Reviewer approves or rejects.

- Approved revision becomes published.

- Previous versions remain accessible to authorised administrators.

Journey E — AI-assisted content creation

- Curator requests an explanation or summary.

- AI provider retrieves or receives approved source context.

- AI creates a proposed revision.

- System stores the proposal as a draft.

- Supporting references are attached.

- Reviewer checks accuracy and quality.

- Only an approved revision can be published.

Journey F — Planning a learning week

- User selects concepts to study.

- User enters estimated hours.

- User defines a weekly learning target.

- User records study sessions.

- System calculates actual hours and completion.

- Dashboard displays remaining work.

- Forecast updates when estimates or targets change.

25. Product Acceptance Criteria

The initial release is acceptable only when the following are demonstrable.

Knowledge

- A concept can be nested below another concept at arbitrary depth.

- A concept can be related to multiple domains without duplicating its canonical identity.

- Parent-child relationships cannot contain cycles.

- Every published concept has an independent page.

Search

- Exact title matches are returned.

- Alias and acronym queries are supported.

- Common spelling mistakes are handled.

- Relevant filters can be combined.

- Unpublished content is not returned to ordinary users.

- Search works when AI is unavailable.

- Search performance meets its agreed test target.

Content versioning

- An edit creates a revision.

- Published content is not silently overwritten.

- Two revisions can be compared.

- A previous version can be restored through a new revision.

- Publication history is auditable.

Resource management

- A resource can be linked to multiple concepts.

- Duplicate resource URLs can be detected.

- Verification state and last-verified date are recorded.

- Broken resources can be flagged.

- Unverified resources are visibly distinguished.

Content ingestion

- Submissions pass validation before processing.

- Duplicate candidates are identified.

- Imported material retains provenance.

- Failed jobs have an identifiable status.

- AI-generated content stays in draft.

- No ingestion process can publish content without human approval.

Security

- Ordinary users cannot access administrative operations.

- User learning data is isolated.

- Secrets are not exposed in frontend code.

- Untrusted content is rendered safely.

- File uploads are restricted.

- URL ingestion has SSRF protections.

- Security-sensitive operations are logged.

Learning tracker

- Weekly and monthly targets can be edited.

- Actual study time is calculated correctly.

- Topic completion is independent of time progress.

- Remaining workload is displayed.

- Forecasts update when estimated effort or targets change.

Practical tools

- Initial browser utilities work without a backend dependency where feasible.

- External tools show official websites and documentation.

- No unrestricted scanning or arbitrary server-side command execution is exposed.

26. Dependencies and Constraints

26.1 Dependencies

- GitHub.

- Cloudflare Pages.

- Supabase PostgreSQL and Auth.

- Custom SMTP for public email delivery.

- Optional external AI providers.

- Local Ollama installation for local AI usage.

26.2 Constraints

- ₹0 starting budget.

- Free-tier limits.

- Limited initial content population capacity.

- Need for manual review of published knowledge.

- AI provider quota and data-use variability.

- Public hosting availability not guaranteed on free tiers.

- No unrestricted execution of security tools.

26.3 Assumptions

- English is the initial content language.

- The first release is a responsive web application.

- Personal use comes first.

- Public release is a future objective.

- AI is optional.

- Content quality is more important than rapidly populating a huge number of pages.

- The initial resource ingestion process is controlled rather than fully automated.

27. Product Decisions

| ID | Decision | Product requirement |
| --- | --- | --- |
| PRD-01 | Initial audience | Personal first, public-ready architecture |
| PRD-02 | Knowledge structure | Unlimited recursive hierarchy |
| PRD-03 | Concept identity | Canonical concepts with reusable relationships |
| PRD-04 | Learning pages | Independent page for each meaningful concept |
| PRD-05 | Search | PostgreSQL FTS + pg_trgm initially |
| PRD-06 | Search flexibility | Provider abstraction |
| PRD-07 | Content versioning | Immutable revisions and rollback |
| PRD-08 | Resources | Dedicated resource repository |
| PRD-09 | Ingestion | Staged, provenance-aware pipeline |
| PRD-10 | AI governance | AI output remains draft until reviewed |
| PRD-11 | AI dependency | Optional |
| PRD-12 | Toolkit | Built-in utilities plus external tool directory |
| PRD-13 | Tool execution | Browser/local/controlled backend according to tool |
| PRD-14 | Learning tracker | Time-based and topic-based progress |
| PRD-15 | Authentication | Email/password |
| PRD-16 | Content language | English initially |
| PRD-17 | Offline | Selective PWA access |
| PRD-18 | Hosting | Cloudflare Pages + Supabase initially |
| PRD-19 | Security | RLS, RBAC, secure ingestion and audit logs |
| PRD-20 | Initial budget | ₹0 target with disclosed free-tier limits |

28. Relationship to the SRS

The PRD defines the product goals, user-facing features, prioritisation, workflows and acceptance criteria.

The SRS defines the detailed system requirements that implement those product outcomes.

The approved SRS v1.0 remains the current Phase 1 requirements baseline.

The following PRD refinements must be reflected in a controlled SRS revision or traceability matrix before implementation:

- Search ranking, typo tolerance, aliases and filters.

- Dedicated immutable content revision model.

- Resource verification and revision history.

- Staged content ingestion and provenance.

- URL and file ingestion safeguards.

- Audit logging and security verification.

- Search quality and performance acceptance targets.

The PRD must not be treated as authorisation to bypass the approved requirement and design process.

29. Approval

Document: CyberNexus Product Requirements Document
Document ID: CNX-PRD-001
Version: 1.0
Status: Final Draft — Pending Owner Approval

Approval confirms that the product scope, priorities, workflows, user outcomes and initial release boundaries are accepted as the basis for detailed system design.

No implementation phase is authorised by this document alone.
