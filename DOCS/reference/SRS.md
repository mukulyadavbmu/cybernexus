CYBERNEXUS

Software Requirements Specification (SRS)

Document ID: CNX-SRS-001
Version: 1.0
Status: Final Draft — Pending Owner Approval
SDLC Phase: Phase 1 — Requirement Analysis
Product Type: Responsive Web Application
Initial Deployment: Personal use
Future Deployment: Public platform
Initial Budget: ₹0 target
Primary Language: English

1. PROJECT OVERVIEW

1.1 Project Introduction

CyberNexus is a comprehensive, expandable technology and cybersecurity knowledge platform designed to provide structured theoretical learning, practical experimentation, technical tools, direct educational resources and personalised learning management.

The application will cover cybersecurity alongside its supporting disciplines, including computer science, operating systems, networking, electronics, embedded systems, artificial intelligence, cryptography, quantum computing, cloud computing and other relevant technologies.

It will function as a combination of:

- Technical encyclopedia

- Structured learning platform

- Cybersecurity toolkit

- Technical resource directory

- Practical laboratory directory

- Personal learning management system

- AI-assisted educational environment

1.2 Problem Statement

Technical knowledge is distributed across numerous disconnected websites, documentation portals, research papers, educational platforms, repositories and practical laboratories.

Learners frequently encounter the following problems:

- Difficulty identifying what to learn.

- Lack of a comprehensive topic hierarchy.

- Incomplete explanations of advanced concepts.

- Difficulty locating exact learning resources.

- Separation between theory and practical learning.

- Lack of structured learning progress tracking.

- Difficulty identifying prerequisites and related concepts.

- Fragmented access to technical tools and documentation.

CyberNexus aims to address these problems through a unified, interconnected and expandable knowledge environment.

1.3 Product Vision

To create an extensive technology knowledge universe in which users can explore any relevant technical subject, understand its underlying mechanisms, access authoritative learning resources, experiment with practical tools and progressively develop advanced technical expertise.

1.4 Primary Objectives

| ID | Objective |
| --- | --- |
| OBJ-01 | Build a comprehensive cybersecurity knowledge universe. |
| OBJ-02 | Include all supporting technology disciplines relevant to cybersecurity. |
| OBJ-03 | Support unlimited-depth hierarchical knowledge structures. |
| OBJ-04 | Provide individual explanations for every meaningful concept. |
| OBJ-05 | Provide direct learning resources for individual concepts. |
| OBJ-06 | Integrate practical cybersecurity utilities. |
| OBJ-07 | Provide an external cybersecurity tool directory. |
| OBJ-08 | Integrate practical exercises, labs and projects. |
| OBJ-09 | Implement AI-assisted learning with human-reviewed publishing. |
| OBJ-10 | Provide personalised learning progress and time estimation. |
| OBJ-11 | Support offline access to selected learning content. |
| OBJ-12 | Keep infrastructure and operating costs as close to zero as feasible. |
| OBJ-13 | Design for eventual public availability. |

2. TARGET AUDIENCE AND USER ROLES

2.1 Initial Audience

The initial application is intended for personal use.

The architecture must nevertheless support future public users without requiring a complete redesign.

2.2 User Roles

A. Learner

Can:

- Explore knowledge domains.

- Study concepts.

- Access learning resources.

- Use practical tools.

- Complete exercises.

- Maintain personal notes.

- Bookmark concepts.

- Track learning progress.

- Manage learning targets.

B. Administrator

Can:

- Create and manage domains.

- Create nested topics and concepts.

- Add and edit explanations.

- Attach learning resources.

- Manage external tools.

- Review AI-generated content.

- Publish verified content.

- Import and export knowledge data.

- Monitor content completeness.

C. Contributor (Future)

Can:

- Suggest new topics.

- Submit educational resources.

- Propose content corrections.

- Submit research references.

Contributor functionality is outside the initial MVP.

3. PROJECT SCOPE

3.1 Knowledge Domains

The application will cover the following primary domains.

- Computer Science Fundamentals

- Computer Architecture

- Operating Systems Internals

- Networking and Network Security

- Web and API Security

- Application Security Engineering

- Cloud and Container Security

- Identity and Access Security

- Offensive Security and Red Teaming

- Defensive Security and Blue Teaming

- Malware Analysis and Reverse Engineering

- Exploit Development

- Vulnerability Research

- IoT and Embedded Systems Security

- Hardware and Silicon Security

- Wireless and RF Security

- Mobile Security

- Automotive Security

- Industrial and OT Security

- Cryptography and Post-Quantum Cryptography

- Digital Forensics and Incident Response

- Threat Intelligence and OSINT

- AI and Machine Learning Security

- Blockchain and Web3 Security

- Governance, Risk and Compliance

- Electronics and Electrical Engineering

- Programming and Software Engineering

- Mathematics for Cybersecurity

- Quantum Computing and Quantum Security

- Emerging Technology and Specialised Security

This is an initial top-level taxonomy, not a closed list. New domains must be addable.

3.2 Recursive Knowledge Architecture

The knowledge hierarchy shall support an unlimited number of nested levels.

Illustrative example:

Computer Science
→ Operating Systems
→ Linux
→ Linux Kernel
→ Memory Management
→ Virtual Memory
→ Paging
→ Page Tables
→ Multi-level Page Tables
→ Page Table Entries
→ Page Table Permissions

Each meaningful node must be capable of becoming an independently accessible learning page.

The system must support:

- Parent-child relationships.

- Cross-domain relationships.

- Prerequisite relationships.

- Related concept relationships.

- Topic aliases.

- Topic classifications.

- Independent topic metadata.

No fixed hierarchy depth shall be imposed by the database schema or application logic.

4. FUNCTIONAL REQUIREMENTS

4.1 Knowledge Universe

Priority: P0

FR-001: The system shall display primary knowledge domains.

FR-002: The system shall support recursive topic nesting.

FR-003: The system shall allow unlimited-depth topic hierarchies.

FR-004: The system shall provide individual pages for meaningful concepts.

FR-005: The system shall support cross-domain relationships.

FR-006: The system shall support topic prerequisites.

FR-007: The system shall provide hierarchical navigation.

FR-008: The system shall display breadcrumbs.

FR-009: The system shall provide a topic tree view.

FR-010: The system shall support topic difficulty and status metadata.

FR-011: The system shall support adding new domains without source-code changes.

FR-012: The system shall support topic aliases and alternative terminology.

4.2 Topic Explanation Engine

Priority: P0

Each concept shall have an independent explanation page.

FR-013: Provide a topic overview.

FR-014: Provide detailed technical explanations.

FR-015: Support beginner, intermediate and advanced explanation levels.

FR-016: Support diagrams and architecture visualisations.

FR-017: Support code snippets and technical examples.

FR-018: Support mathematical notation.

FR-019: Explain internal mechanisms and implementation details.

FR-020: Explain real-world applications.

FR-021: Explain relevant security implications.

FR-022: Include vulnerabilities and mitigations where applicable.

FR-023: Display prerequisites.

FR-024: Display related concepts.

FR-025: Display technical terminology.

FR-026: Support explanation references and citations.

FR-027: Maintain explanation revision history.

4.3 Learning Resource Management

Priority: P0

FR-028: Every meaningful concept shall support individually associated resources.

FR-029: Multiple resources shall be attachable to one concept.

FR-030: Resources shall be categorised by type.

Supported resource types:

- Official documentation

- Tutorials

- Video lectures

- Books

- Research papers

- Technical blogs

- Interactive labs

- Online courses

- GitHub repositories

- CVE references

- Security advisories

- Technical standards

- RFC documents

FR-031: Resources shall link directly to the relevant page or learning material.

FR-032: Resource records shall contain a title and URL.

FR-033: Record publisher or author when available.

FR-034: Record free or paid status.

FR-035: Record estimated learning duration where available.

FR-036: Record resource difficulty.

FR-037: Maintain verification status.

FR-038: Detect and flag broken resources.

FR-039: Record last verification date.

FR-040: Support sharing resources between related concepts.

FR-041: Do not invent or automatically publish unverified direct URLs.

FR-042: Explicitly identify when a suitable resource cannot be found.

4.4 Practical Cybersecurity Toolkit

Priority: P0

The application shall provide integrated utilities and an external tool directory.

A. Built-in utilities

Initial categories:

Networking

- Subnet calculator

- CIDR calculator

- IP address converter

- Binary and hexadecimal converter

- Port reference

- HTTP header analyser

- DNS lookup

Cryptography

- Hash generator

- Hash identifier

- Base64 encoder and decoder

- JWT decoder

- HMAC calculator

- Encryption and decryption playground

Web Security

- URL encoder and decoder

- HTML entity encoder

- JSON formatter

- Regular expression tester

- HTTP request builder

- Security header analyser

Programming and Systems

- Linux command reference

- SQL query playground

- ASCII converter

- File signature analyser

- Assembly instruction reference

- Password entropy estimator

These are initial candidates, not an exhaustive tool inventory.

B. External cybersecurity tool directory

Each external tool shall have an independent reference page containing:

- Tool name.

- Description.

- Domain.

- Primary purpose.

- Official website.

- Official documentation link.

- Installation instructions.

- Usage examples.

- Common commands where applicable.

- Related concepts.

- Practical learning resources.

- Licence or availability information where known.

External references are mandatory for every external tool listing.

C. Tool execution architecture

Tool execution shall use a hybrid approach.

- Browser execution for suitable client-side utilities.

- Backend execution for tools requiring controlled server processing.

- Local execution or external integrations for tools requiring operating-system access, specialised hardware or dedicated environments.

The system shall not attempt to execute every security tool inside the browser.

All active security-testing functions must operate only within owned or explicitly authorised environments.

4.5 Practical Labs and Projects

Priority: P0

FR-043: Every applicable concept shall support practical exercises.

FR-044: Exercises shall include prerequisites.

FR-045: Support beginner, intermediate and advanced exercises.

FR-046: Provide practical instructions.

FR-047: Provide project-based learning.

FR-048: Track exercise completion.

FR-049: Support external lab references.

FR-050: Support CTF and challenge references.

FR-051: Provide safe lab environment instructions.

4.6 AI Learning Assistant

Priority: P1

FR-052: AI shall explain concepts.

FR-053: AI shall simplify complex technical topics.

FR-054: AI shall answer topic-specific questions.

FR-055: AI shall recommend related topics.

FR-056: AI shall generate practice questions.

FR-057: AI shall assist in creating learning paths.

FR-058: AI shall retrieve relevant permanent knowledge-base material.

FR-059: AI responses shall distinguish retrieved references from generated explanations.

FR-060: AI-generated permanent content shall initially be saved as a draft.

FR-061: Draft content shall require administrator review before publication.

FR-062: Support interchangeable AI providers.

FR-063: Support local AI inference where practical.

FR-064: Core application features shall work without an AI provider.

FR-065: AI usage shall be subject to provider quotas and availability.

4.7 Personal Learning and Progress Tracking

Priority: P0

This module is a major product feature.

The application shall support user-defined learning estimates and measurable progress targets.

A. Individual topic planning

FR-066: Users shall be able to estimate the time required for a topic.

FR-067: Users shall be able to assign estimated learning hours to individual topics.

FR-068: Users shall be able to record actual time spent.

FR-069: Users shall be able to update estimated durations.

FR-070: Users shall be able to mark topics as planned, in progress, completed or paused.

B. Weekly targets

FR-071: Users shall define weekly learning-hour targets.

FR-072: Users shall define weekly topic-completion targets.

FR-073: The system shall calculate planned weekly learning time.

FR-074: The system shall compare actual progress with weekly targets.

FR-075: The system shall display remaining weekly learning hours.

FR-076: The system shall estimate how much planned work can be completed during the remaining week.

C. Monthly targets

FR-077: Users shall define monthly learning-hour targets.

FR-078: Users shall define monthly completion targets.

FR-079: The system shall calculate monthly progress.

FR-080: The system shall compare actual performance with monthly plans.

FR-081: The system shall estimate remaining monthly workload.

D. Forecasting

FR-082: The system shall estimate expected completion dates based on planned study hours and remaining estimated work.

FR-083: The system shall distinguish estimated completion from actual completion.

FR-084: Forecasts shall update when the user changes estimates or study targets.

FR-085: Forecasts shall identify when planned workload exceeds available study time.

E. Dashboard

The learning dashboard shall display:

- Total planned learning hours.

- Actual learning hours.

- Weekly learning target.

- Weekly progress.

- Monthly learning target.

- Monthly progress.

- Planned topic completions.

- Completed topics.

- Remaining topics.

- Estimated completion dates.

- Progress against schedule.

- Learning history.

- Delayed and paused topics.

F. Personal Learning Management

FR-086: Users shall be able to create bookmarks.

FR-087: Users shall be able to maintain private notes.

FR-088: Users shall be able to save learning paths.

FR-089: Users shall be able to access learning history.

FR-090: Users shall be able to modify learning estimates.

Progress calculations must distinguish between topic-count completion and time-based completion.

4.8 Search and Discovery

Priority: P0

FR-091: Global topic search.

FR-092: Resource search.

FR-093: Tool directory search.

FR-094: Search using technical abbreviations.

FR-095: Filter by domain.

FR-096: Filter by difficulty.

FR-097: Filter by resource type.

FR-098: Display related concepts.

FR-099: Display prerequisite concepts.

4.9 Assessment and Revision

Priority: P1

- Topic-wise quizzes.

- Multiple-choice questions.

- Technical questions.

- Scenario-based assessments.

- Flashcards.

- Revision history.

- Knowledge-gap identification.

- Assessment performance tracking.

4.10 Research and Vulnerability Intelligence

Priority: P2

- CVE references.

- Vulnerability advisories.

- MITRE ATT&CK relationships.

- Research paper library.

- Security conference references.

- Technical research articles.

- Publication dates.

- Vulnerability update tracking.

4.11 Content Administration

Priority: P0

FR-100: Create domains and topics.

FR-101: Edit and archive topics.

FR-102: Add nested concepts.

FR-103: Manage explanations.

FR-104: Manage resource links.

FR-105: Manage external tools.

FR-106: Review AI-generated drafts.

FR-107: Publish approved content.

FR-108: Import structured content.

FR-109: Export structured content.

FR-110: Detect incomplete pages.

FR-111: Detect missing resource references.

FR-112: Maintain content revision history.

FR-113: Validate duplicate topic identifiers.

FR-114: Validate parent-child relationships.

4.12 Authentication and User Management

Priority: P0

FR-115: Provide email-and-password registration.

FR-116: Provide email-and-password login.

FR-117: Support secure password hashing.

FR-118: Support password reset.

FR-119: Support session management.

FR-120: Support role-based access control.

FR-121: Protect private user notes and learning records.

FR-122: Allow future public user registration.

Google authentication is not required in the initial release.

4.13 Offline Access

Priority: P2

FR-123: Support optional offline access.

FR-124: Allow users to save selected learning content.

FR-125: Cache selected explanations and diagrams.

FR-126: Display offline availability status.

FR-127: Synchronise supported progress changes when connectivity returns.

FR-128: Clearly indicate that live AI, external links and certain utilities may require internet access.

5. NON-FUNCTIONAL REQUIREMENTS

5.1 Performance

- Efficient rendering of large topic trees.

- Pagination or progressive loading for large collections.

- Optimised search.

- Avoid loading unnecessary diagrams and media.

- Minimise unnecessary network requests.

5.2 Scalability

- Support thousands of topics.

- Support large resource collections.

- Support additional technology domains.

- Support future multiple users.

- Support additional AI providers.

5.3 Security

- Server-side access control.

- Secure password hashing.

- Input validation and sanitisation.

- Protection against SQL injection.

- Protection against XSS and CSRF.

- Secure session handling.

- Rate limiting.

- Secure secret management.

- Appropriate content security policies.

- Audit logging for administrative changes.

- Secure file handling.

- Isolation of practical execution environments.

5.4 Maintainability

- Modular source-code organisation.

- Reusable UI components.

- Consistent API conventions.

- Database migration management.

- Documented architecture.

- Automated tests.

5.5 Accessibility

- Responsive interface.

- Keyboard accessibility.

- Appropriate colour contrast.

- Readable typography.

- Accessible forms and navigation.

5.6 Cost

- Target initial infrastructure expenditure: ₹0.

- Prefer open-source software.

- Prefer free hosting tiers.

- Avoid mandatory paid AI services.

- Avoid unnecessary third-party subscriptions.

Free-tier limits and terms must be verified during the Feasibility Study.

6. DATA REQUIREMENTS

The proposed data entities are:

- User

- Role

- Domain

- Topic

- TopicRelationship

- Prerequisite

- Explanation

- Resource

- ResourceVerification

- Tool

- Lab

- Project

- Assessment

- Question

- UserProgress

- UserNote

- Bookmark

- LearningPlan

- LearningTarget

- StudySession

- LearningEstimate

- AIConversation

- ContentDraft

- ContentRevision

Data architecture requirements

- Topics must use recursive parent-child relationships.

- Cross-domain relationships must be stored separately.

- Resources must support many-to-many topic relationships.

- User learning records must be associated with individual users.

- Administrative content must be independent of user-specific progress.

- Content must be exportable in structured formats.

- Deleting a user must not accidentally delete shared knowledge content.

7. LEARNING PROGRESS CALCULATION REQUIREMENTS

The progress system shall maintain two separate measurements.

7.1 Time-Based Progress

Actual study hours divided by planned study hours.

Example:

Weekly target: 12 hours
Actual study time: 8 hours

Time progress = 66.67%.

7.2 Topic Completion Progress

Completed topics divided by planned topics.

Example:

Planned topics: 10
Completed topics: 6

Topic progress = 60%.

These values must not be treated as interchangeable.

7.3 Forecasting

Estimated remaining workload shall be compared against the user's available weekly study hours.

Expected completion time:

Remaining estimated hours / Available weekly study hours.

Forecasts must be recalculated when the user changes the workload, topic estimates or weekly availability.

The system must label these results as estimates, not guaranteed completion dates.

8. RESOURCE QUALITY AND CONTENT GOVERNANCE

Every published technical concept should have:

- A meaningful title.

- An individual explanation.

- Relevant learning resources or an explicit unavailable status.

- Appropriate difficulty metadata.

- Relevant prerequisites.

- Related concepts where applicable.

- Source references for sourced technical claims.

- A review status.

- A last-reviewed date.

Resource verification statuses:

- Unverified

- Verified

- Needs Review

- Broken

- Archived

Content publication statuses:

- Draft

- Under Review

- Verified

- Published

- Needs Updating

- Archived

AI-generated content must not automatically become verified content.

9. USE CASES

UC-01: Explore Knowledge

Actor: Learner.

The learner opens a domain, explores nested topics and opens an individual concept page.

Expected result: The selected concept is accessible independently, with its hierarchy and relationships visible.

UC-02: Study a Concept

Actor: Learner.

The learner opens a concept, reads explanations, views diagrams, studies technical examples and explores prerequisites.

Expected result: A structured learning experience.

UC-03: Access Learning Resources

Actor: Learner.

The learner opens a concept's resource section, selects a resource and accesses its exact external destination.

Expected result: Direct access to relevant educational material.

UC-04: Use a Built-in Utility

Actor: Learner.

The learner selects a tool, supplies permitted input and receives a result.

Expected result: Utility functions correctly in its supported execution environment.

UC-05: Discover External Tools

Actor: Learner.

The learner searches the external tool directory and accesses the tool's official website, documentation and practical references.

Expected result: The learner can understand and start using an existing cybersecurity tool.

UC-06: Manage Knowledge

Actor: Administrator.

The administrator creates a domain, adds nested concepts, attaches explanations and resources and publishes approved content.

Expected result: New knowledge becomes available without modifying source code.

UC-07: Track Learning Progress

Actor: Authenticated learner.

The learner assigns topic estimates, sets weekly and monthly targets, records study time and checks progress.

Expected result: The system displays actual performance and estimated completion timelines.

UC-08: AI-Assisted Learning

Actor: Learner.

The learner asks a topic-related question and receives an AI-generated response supported by retrieved knowledge-base references.

Expected result: Context-aware educational assistance.

UC-09: Review AI Content

Actor: Administrator.

AI-generated material is submitted as a draft. The administrator reviews, corrects and publishes or rejects it.

Expected result: Only reviewed material becomes permanent published knowledge.

UC-10: Import Knowledge

Actor: Administrator.

The administrator uploads structured knowledge data, reviews validation results and confirms import.

Expected result: Multiple nested topics can be added efficiently.

10. MVP PRIORITISATION

P0 — Essential Initial Release

- Responsive interface.

- Authentication.

- Knowledge hierarchy.

- Individual topic pages.

- Explanations.

- Direct resource management.

- Cross-domain relationships.

- Search.

- Administration.

- JSON import and export.

- Initial built-in utilities.

- External tool directory.

- Practical exercise references.

- Personal progress tracking.

- Weekly and monthly targets.

- Estimated completion forecasts.

- Bookmarks and notes.

- Basic resource verification.

P1 — Subsequent Expansion

- AI provider abstraction.

- Local AI integration.

- AI tutor.

- Knowledge graph.

- Advanced learning paths.

- Quizzes.

- Flashcards.

- Advanced resource recommendations.

P2 — Future Expansion

- CVE intelligence.

- Advanced virtual labs.

- Community contributions.

- Offline content packages.

- PWA installation.

- Public learning profiles.

- Advanced research monitoring.

11. ACCEPTANCE CRITERIA

The initial product will be considered functionally acceptable when:

- A user can navigate a hierarchy of at least ten nested levels.

- Every seeded concept has an individual page.

- Every seeded concept has an explanation.

- Every seeded concept has relevant direct resources or an explicit unavailable status.

- One resource can be associated with multiple concepts.

- Cross-domain relationships work.

- Global search can locate nested concepts.

- Built-in utilities produce correct results for their supported inputs.

- External tool pages contain official reference links.

- Administrators can manage content without modifying source code.

- Structured knowledge can be imported and exported.

- Users can create accounts and sign in securely.

- Users can record estimated and actual study time.

- Weekly and monthly progress calculations work.

- Estimated completion forecasts update correctly.

- Core functionality works without AI.

- AI drafts require review before publication.

- The application works on desktop and mobile.

- User-specific learning data is protected.

- Application content can be backed up and restored.

12. CONSTRAINTS AND ASSUMPTIONS

- Initial development is performed by one developer with AI-assisted development.

- Initial budget is zero.

- The application will initially be used privately.

- Public-release-ready architecture is required.

- English is the initial content language.

- Hybrid execution is required for practical utilities.

- Selected content may be available offline.

- AI is optional.

- External learning resources may change or become unavailable.

- Third-party APIs may impose usage limits.

- No unrestricted remote scanning or arbitrary code execution will be provided.

13. FUTURE EXPANSION

Potential future capabilities:

- Public registrations.

- Multiple user learning profiles.

- Community contributions.

- Advanced interactive knowledge graphs.

- Virtual laboratory environments.

- Integrated CTF platforms.

- Additional language support.

- Advanced AI research assistance.

- Android application.

- Advanced offline learning.

- Security research monitoring.

14. PROJECT APPROVAL

This document defines the initial approved requirements baseline for CyberNexus.

Any substantial changes to scope, priorities or core behaviour should be recorded through requirement change management.

Project Owner: Mukul
Document: CNX-SRS-001
Version: 1.0
Approval Status: Pending explicit owner approval
