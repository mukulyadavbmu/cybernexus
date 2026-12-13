CYBERNEXUS

# Testing Strategy

## Quality gates, test levels, security verification, search benchmarks and release acceptance

| Document ID | CNX-TEST-001 |
| --- | --- |
| Version | 1.0 |
| Date | December 2, 2026 |
| Status | Proposed - Pending Owner Approval |
| Requirements baseline | SRS v1.0; PRD v1.0; Feasibility Study v1.1; System Design Document v1.0 |
| Product | CyberNexus |

PROJECT DOCUMENTATION

# 1. Purpose

This document defines how CyberNexus will be tested from the first migration through personal release and later expansion. It establishes the test pyramid, quality gates, test data rules, security checks, search evaluation, release criteria and defect handling process.

| TESTING STATUS This is a strategy document. It does not claim that test suites have been implemented or that the application has passed any test. |
| --- |

# Document map

- Quality objectives and principles

- Test levels and tooling

- Feature-specific test plans

- Security and privacy testing

- Search quality and performance

- Test data and environments

- Defect management and release gates

# 2. Quality objectives

| Objective | Expected result | Evidence |
| --- | --- | --- |
| Functional correctness | Features meet approved acceptance criteria. | Automated tests and demonstrated user journeys. |
| Data integrity | Relationships, revisions and progress remain consistent. | Database constraints, transaction tests and migration tests. |
| Access control | Users cannot access records or operations outside their permissions. | RLS tests and negative authorisation tests. |
| Search usefulness | Relevant results appear for exact, alias and typo queries. | Golden query set, relevance checks and latency measurements. |
| Content integrity | Drafts are not published without approval; history is preserved. | Workflow tests and revision-history checks. |
| Security | Inputs, content and integrations are handled safely. | Threat-focused tests, dependency scans and security review. |
| Usability/accessibility | Core flows are understandable and usable on desktop/mobile. | Responsive, keyboard and accessibility checks. |
| Recoverability | Database data and application releases can be recovered. | Export/restore and deployment rollback exercises. |

# 3. Testing principles

- Test behaviour at the layer where the rule is enforced.

- Database constraints and RLS receive direct tests; do not rely only on frontend tests.

- Every security-sensitive permission has at least one positive and one negative test.

- Use deterministic fixtures and synthetic data.

- Test error, loading, empty and permission-denied states.

- Run focused tests on every pull request and broader end-to-end tests before release.

- Treat search relevance and content quality as measurable product quality, not only technical correctness.

- Do not use production personal data in ordinary test environments.

# 4. Test levels and tools

| Level | Scope | Suggested tools | When |
| --- | --- | --- | --- |
| Static analysis | Formatting, lint, type correctness, dependency checks. | ESLint, TypeScript, formatter, dependency audit. | Every pull request. |
| Unit | Pure functions, validation, calculations, mapping and ranking utilities. | Vitest. | Every pull request. |
| Component | React component states and user interactions. | Vitest + React Testing Library. | Every feature pull request. |
| Database integration | Constraints, RPCs, RLS, transactions, migrations and indexes. | Supabase local stack, SQL tests, scripted integration tests. | Every database change. |
| API/service integration | Service contracts, external provider adapters and error handling. | Vitest/fetch mocks; controlled test endpoints. | Every integration change. |
| End-to-end | Real user journeys across UI and backend. | Playwright. | Critical PR smoke tests; full pre-release suite. |
| Security | Auth, access control, input handling, ingestion, storage and secrets. | Focused manual review, automated checks, OWASP ASVS mapping. | Continuously and before release. |
| Performance | Search, hierarchy queries, list pages and dashboard queries. | PostgreSQL EXPLAIN ANALYZE; repeatable scripts. | At milestones and before release. |
| Recovery | Export, restore, migration and deployment rollback. | Supabase CLI, documented restore procedure. | Before personal/public release and periodically. |

# 5. Test environments

| Environment | Purpose | Data and secrets rules |
| --- | --- | --- |
| Local development | Feature development, unit and integration tests. | Synthetic data; local-only secrets; no production credentials. |
| CI | Repeatable checks on branches and pull requests. | Ephemeral or isolated test database; secrets limited to minimum required. |
| Preview/staging | Validate integrated application before production. | Isolated project/configuration; never connect preview to production data. |
| Production | Live personal/public application. | Real user data; no destructive test execution; monitoring and backup policy apply. |

If a separate hosted staging database is not affordable, use the local Supabase stack and synthetic fixtures rather than pointing a preview deployment at production.

# 6. Test pyramid and execution policy

The test suite should be weighted toward fast unit and database tests, with a smaller set of end-to-end journeys covering the highest-risk workflows. Not every UI component requires browser automation, but authentication, publication, resource ingestion, search and learning progress do.

| Suite | Expected role | Pull request gate |
| --- | --- | --- |
| Lint + type check | Catch style, syntax and type regressions. | Required. |
| Unit + component | Validate calculations, validation and UI behaviour. | Required. |
| Migration + RLS | Validate schema compatibility and data ownership. | Required when database/security changes are involved. |
| E2E smoke | Validate essential application flow. | Required for major feature changes. |
| Full E2E and performance | Broad regression and representative data tests. | Required before release. |
| Security review | Threat-focused review and ASVS coverage. | Required before public release; targeted reviews continuously. |

# 7. Feature test strategy

## 7.1 Authentication and roles

- Successful registration, email verification, login, logout and password reset.

- Invalid credentials and expired/invalid session behaviour.

- Unverified account restrictions as configured.

- Role assignment cannot be changed by a learner through direct API calls.

- Privilege changes take effect according to the documented session/claims strategy.

- Service-role and AI keys are absent from browser bundles and public source maps.

## 7.2 Knowledge hierarchy

- Create root concepts and concepts at multiple nested levels.

- Retrieve descendants, ancestors and breadcrumbs using recursive queries.

- Reject self-parenting and ancestor cycles.

- Change a parent safely and verify the resulting path.

- Associate one concept with multiple domains without creating duplicate canonical records.

- Verify archived/unpublished concepts are not exposed to ordinary users.

## 7.3 Content versioning and publication

- Every edit creates a new revision number.

- Published revision content cannot be mutated in place.

- Draft changes do not alter the public page.

- Only authorised reviewers can approve and publish.

- Concurrent publication attempts are handled safely.

- Rollback creates a new revision and preserves all historical versions.

- Audit events correctly identify actor, target, action and outcome.

## 7.4 Resource management

- Canonical URL normalisation produces stable duplicate checks.

- DOI or external identifiers are preserved accurately where available.

- One resource can be associated with multiple concepts.

- Removing an association does not delete the canonical resource.

- Verification history is retained when resource metadata changes.

- Broken, unverified and verified states are displayed distinctly.

## 7.5 Content ingestion

- Invalid schemes and unsupported file types are rejected.

- Source allowlist is enforced server-side.

- Private IP, loopback, link-local and redirect-to-private destinations are rejected.

- Response size and timeout limits are enforced.

- Duplicate candidates are surfaced rather than silently merged.

- Failed jobs preserve safe error information and can be retried appropriately.

- AI-generated/imported material remains draft until human approval.

- Uploaded content is never executed.

## 7.6 Search

- Exact title, slug and identifier match.

- Acronym and alias match, including common cybersecurity abbreviations.

- Typo-tolerant result for suitable query lengths.

- Weighted ranking prefers title/alias over generic body match.

- Combined filters produce correct intersections.

- Pagination is stable and does not duplicate or skip results unexpectedly.

- Unpublished and unauthorised records are excluded.

- Search projection rebuild produces the same searchable corpus as canonical data.

- Empty and very short queries avoid expensive fuzzy scans.

## 7.7 Learning tracker

- Weekly and monthly targets can be created, updated and retrieved by their local period boundary.

- Actual study time is summed from valid sessions only.

- Planned time and actual time remain distinct.

- Time progress and topic completion are independently calculated.

- Zero planned hours/topics do not produce NaN, infinity or misleading percentages.

- Timezone changes and daylight-saving boundaries are handled by the chosen IANA timezone logic.

- Forecasts respond to changed estimates and targets and remain labelled as estimates.

- A user cannot view or edit another user’s notes, progress or sessions.

## 7.8 Toolkit

- Browser utilities validate input and handle malformed data gracefully.

- Passwords and private cryptographic inputs remain local unless a feature explicitly requires otherwise and obtains clear consent.

- JWT decoding is clearly distinguished from signature verification.

- External tools display official site and documentation links.

- No public endpoint enables unrestricted scanning or arbitrary command execution.

## 7.9 AI

- Provider adapters comply with the same request/response contract.

- Provider timeout, rate limit and failure are handled without breaking core product functions.

- Retrieved sources are included and visible where required.

- AI output is labelled as generated and never auto-published.

- Prompt-injection content in imported resources cannot invoke privileged operations.

- Provider privacy and data-use settings are documented and tested for the configured plan.

# 8. Security testing strategy

Security testing should be mapped to OWASP ASVS 5.0.0. The owner should select the required verification level and applicable controls before the public release gate. The project should not claim ASVS compliance merely because a checklist exists.

| Area | Test examples | Expected evidence |
| --- | --- | --- |
| Authentication | Password reset abuse, session expiry, account enumeration controls and rate limits. | Test records and configuration review. |
| Authorisation | Direct object reference manipulation; cross-user record access; role escalation. | Negative RLS/API tests. |
| Input validation | SQL injection payloads in user inputs, stored XSS, malformed JSON/CSV and oversized strings. | Automated validation and safe error responses. |
| Content rendering | Script tags, event handlers, unsafe URLs and Markdown HTML. | Sanitisation tests and browser verification. |
| Ingestion | SSRF targets, redirects, DNS changes, large responses and malformed metadata. | Blocked requests and safe job outcomes. |
| File handling | MIME/extension mismatch, oversized files, path manipulation and active content. | Upload rejection and private storage tests. |
| Secrets | Search built assets and repository history for secret patterns. | Secret-scan report and remediation record. |
| Audit | Verify sensitive events recorded without tokens/passwords/private content. | Audit event tests and log inspection. |

All active security testing must target owned environments or explicitly authorised systems. Production systems should not be subjected to destructive or uncontrolled tests.

# 9. Search relevance and performance testing

## 9.1 Golden query set

| Query class | Example | Expected behaviour |
| --- | --- | --- |
| Exact title | SQL Injection | Canonical concept ranks first. |
| Alias/acronym | BOLA | Broken Object Level Authorization is discoverable. |
| Typo | sql injction | SQL Injection appears for suitable input length. |
| Cross-domain | Linux memory management | Relevant OS concepts and resources appear. |
| Tool name | Wireshark | Tool catalogue result and relevant resources appear. |
| Identifier | CVE identifier | Exact matching record appears if catalogued. |
| Filtered | Free beginner web security labs | Filter intersection returns only eligible records. |

## 9.2 Initial performance targets

| Metric | Initial target | Measurement condition |
| --- | --- | --- |
| Search UI response | Within 1 second for ordinary queries. | Representative test environment, warm/cold runs recorded. |
| Database search p95 | Under 500 ms. | 10,000-document representative dataset, indexed, filters included. |
| Exact match ranking | Exact title/slug/alias outranks broad body-only result. | Golden query set. |
| Search rebuild | Completes without missing published records. | Compare canonical eligible records to projection after rebuild. |
| Hierarchy query | Meets agreed interactive target at representative depth and branching. | Synthetic tree with measured depth and node count. |

These are initial engineering targets, not service-level guarantees. Record database size, compute tier, cache state and query plan with each benchmark so results can be compared meaningfully.

# 10. Test data strategy

- Use synthetic identities and emails for automated tests.

- Create deterministic concept trees with multiple depths, aliases, cross-domain links and deliberate cycle attempts.

- Create resource fixtures with canonical URL duplicates, DOI identifiers and varying verification states.

- Create revisions with draft, rejected, approved, published and rollback scenarios.

- Create personal learning records for multiple users to validate ownership boundaries.

- Use a generated 10,000-document search corpus for initial performance tests.

- Do not copy real personal notes, credentials, tokens or private production content into fixtures.

# 11. Migration and regression testing

1.  Apply all migrations to an empty local database.

2.  Apply migrations to a database representing the previous supported schema version.

3.  Run schema constraint and RLS tests.

4.  Load seed fixtures and verify referential integrity.

5.  Run critical application integration tests.

6.  Verify a fresh deployment can reconstruct the required schema from repository migrations.

7.  Test a documented recovery procedure for destructive or failed migration scenarios.

# 12. Accessibility and compatibility

- Use semantic headings, labels, buttons and landmarks.

- All essential flows must be keyboard operable.

- Inputs must have accessible labels and validation feedback.

- Focus must remain visible and move predictably in dialogs and navigation.

- Check text contrast and zoom behaviour.

- Test current major desktop browsers and representative mobile viewport widths.

- Use automated accessibility checks as aids, supplemented by manual keyboard review.

# 13. Defect management

| Severity | Definition | Release handling |
| --- | --- | --- |
| Critical | Data exposure, privilege escalation, destructive data loss, arbitrary execution or total service compromise. | Release blocker; immediate triage. |
| High | Core workflow broken, major data integrity failure, publication bypass or serious security weakness. | Release blocker unless formally risk-accepted with mitigation. |
| Medium | Significant feature defect with workaround; partial search/learning/functionality failure. | Prioritise for milestone; may be accepted with documented workaround. |
| Low | Cosmetic, minor usability or non-blocking inconsistency. | Schedule according to impact and effort. |

Every defect should include reproduction steps, environment, expected/actual result, severity, evidence, affected requirement, owner and resolution. Closed defects require a regression test where practical.

# 14. CI quality gates

| Gate | Required checks |
| --- | --- |
| Pull request | Lint, TypeScript, unit tests, changed-module component tests, migration checks where applicable, secret/dependency checks. |
| Merge to main | Required review, all PR gates green, migration files reviewed, preview smoke test. |
| Release candidate | Full critical E2E, RLS tests, search benchmark, accessibility review, backup/restore check, security review. |
| Production deployment | Approved change, environment check, migrations applied in controlled order, smoke test and rollback path confirmed. |

# 15. Release acceptance criteria

- All P0 functional acceptance criteria pass.

- No unresolved Critical defects.

- No unresolved High security or data-integrity defects without explicit risk acceptance and mitigation.

- RLS negative tests cover all private user data classes.

- Content publication and rollback workflows pass end-to-end.

- Search golden queries and benchmark targets pass or deviations are approved.

- Database export and restoration are demonstrated.

- Authentication email delivery is tested for the intended signup mode.

- Production secrets are configured outside source control.

- Operational and recovery instructions are available.

# 16. Test reporting

For each milestone, record: test run date, commit or release identifier, environment, suite, passed/failed/skipped counts, linked defects, performance results, security findings and approval decision. A green test run is evidence for that code state only; it does not imply that later changes are covered.

# 17. References

- OWASP ASVS

- OWASP Testing Guide

- NIST Secure Software Development Framework

- Vitest

- Playwright

- React Testing Library

- Supabase local development
