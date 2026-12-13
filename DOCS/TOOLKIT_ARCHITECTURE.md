# CyberNexus — Practical Toolkit Architecture

**Last updated:** December 4, 2026  
**Milestone:** Roadmap Phase 9 — Practical Toolkit  
**Owning Module:** `src/modules/toolkit/`

---

## 1. Module Architecture & Separation

The Practical Toolkit follows a clean boundary separating static reference catalogs, deterministic client-side computation engines, validation schemas, reusable UI components, and knowledge-discovery queries:

```text
src/modules/toolkit/
  types/toolkit.types.ts                # Core catalog & execution classification types
  schemas/toolkit.schemas.ts            # Zod input schemas, category labels & execution tags
  utilities/
    networkCalculators.ts               # IPv4 CIDR, IPv4/IPv6 converter, Ports, local/DoH DNS
    webSecurityAnalyzers.ts             # Headers, JWT decode-only, URL/HTML, HTTP Builder, JSON, Regex
    cryptoEngine.ts                     # Web Crypto SHA digests, Base64/URL, HMAC, AES-GCM + Caesar
    systemFileAnalyzers.ts              # Linux CLI handbook, ASCII, Magic Bytes, Entropy, PCAP metadata
  data/
    utilitiesCatalog.ts                 # Version-controlled metadata for all 20 built-in utilities
    externalToolsCatalog.ts             # Version-controlled metadata for all 26 external tools
  services/toolkitService.ts            # Local search/filtering + SearchProvider concept/resource resolver
  hooks/useToolkitQueries.ts            # TanStack Query hook for live related concepts/resources
  components/
    ToolkitBadges.tsx                   # Visual distinction (Browser vs Explicit Network vs External Tool)
    ToolCard.tsx                        # Shared directory card
    CopyTextButton.tsx                  # Accessible clipboard action
    RelatedKnowledgePanel.tsx           # Published concept & verified resource integration
    UtilityPanelLayout.tsx              # Consistent explanation/security/examples/limitations frame
    UtilityWorkbench.tsx                # Dispatcher mapping slug -> interactive tool UI
    utilities/                          # Category UI workspaces (Networking, Web, Crypto, System/Security)
  pages/
    ToolkitPage.tsx                     # /tools landing hub with search, category pills & execution filter
    UtilityDetailPage.tsx               # /tools/utilities/:utilitySlug interactive utility route
    ExternalToolDetailPage.tsx          # /tools/directory/:toolSlug external tool reference sheet
```

---

## 2. Database vs. Static Registry Design Decision (`CONF-013` / `DD-13`)

Rather than adding an unnecessary `tool_catalog` database table for static definitions, both catalogs live in version-controlled TypeScript registries (`utilitiesCatalog.ts`, `externalToolsCatalog.ts`). This avoids redundant database migrations and guarantees instant zero-latency offline loading while reusing CyberNexus's existing database-backed `SearchProvider` (`public.search_knowledge`) to connect tools and utilities to **published concepts** and **verified resources** without duplicating canonical records or exposing unverified drafts.

---

## 3. Execution Classification & Security Controls

1. **Clear Execution Distinction:** Every entry renders an `ExecutionTypeBadge` distinguishing:
   - `browser_utility` (*Browser Utility — Local Only*): Pure in-memory TypeScript + Web Crypto execution. Sensitive inputs (passphrases, HMAC keys, JWTs, capture bytes, file header slices) never leave browser memory or persist to storage/logs.
   - `browser_with_explicit_network` (*Browser + Explicit Public Query*): DNS Lookup parses zone/`dig` records completely offline and gates optional Cloudflare DoH (`cloudflare-dns.com`) behind strict public FQDN Zod validation (`publicDomainSchema` blocking `localhost`, `.local`, `.internal`, `.arpa`, and IP literals) and an explicit user button click.
   - `external_tool` (*External Tool — Install Separately*): Displays verified official links, OS support, install steps, safe command examples, and an explicit banner stating the tool does **not** execute inside CyberNexus.
2. **Domain-Specific Guards:**
   - **JWT Decoder:** Prominently displays `"Signature NOT Verified"` alerts, flags `alg: none`, and checks expiration without claiming authenticity.
   - **HTTP Request Builder:** Validates destination URLs with `validateExternalResourceUrl` (SSRF protection), flags plaintext HTTP and query-string credentials, and emits local Raw HTTP / `curl` / `fetch()` previews without firing proxy requests.
   - **Regex Tester:** Caps sample input at 20,000 characters and surfaces nested-quantifier ReDoS warnings.
   - **File Signature & PCAP Analyzers:** Inspect local `ArrayBuffer` slices (`0..64` bytes for signatures; capped header walk for `.pcap`/`.pcapng`) safely offline with zero execution or upload.
   - **Password Entropy Estimator:** Uses `autoComplete="off"`, zero persistence, and explicitly disclaims that entropy bounds search space only and never guarantees password security.

---

## 4. Knowledge, Resource & Search Integration

- **Detail Pages (`RelatedKnowledgePanel`):** Queries `getSearchProvider().search(...)` for matching published `concept` and verified `resource` entries in CyberNexus alongside safe `/search?q=...` topic links.
- **Global Search (`/search`):** `SearchPage.tsx` calls `searchToolkitCatalog(activeQuery, 6)` so searching technical keywords (`subnet`, `jwt`, `wireshark`, `nmap`, etc.) surfaces direct links to Toolkit utilities and external tools alongside database search results.

---

## 5. Testing Strategy

- **Unit Suite (`tests/unit/toolkit-utilities-and-catalog.test.ts`):** Verifies catalog completeness (20 utilities + 26 external tools with SSRF-safe official URLs), subnet math, IP conversions, DNS FQDN guards, header grading, JWT decoding, codecs, SSRF request builder checks, JSON prototype inspection, Regex ReDoS warnings, Web Crypto SHA-256/HMAC/AES-256-GCM, file signatures, password entropy, and binary PCAP parsing.
- **Component Suite (`tests/components/toolkit-pages.test.tsx`):** Tests `/tools` catalog filtering, interactive `/tools/utilities/subnet-calculator`, `/tools/utilities/jwt-decoder` non-verification alerts + verified concept/resource links, `/tools/directory/wireshark` reference details, and `/search` toolkit integration.
- **Playwright E2E (`tests/e2e/toolkit.spec.ts`):** Verifies live UI navigation across `/tools`, interactive utilities, and external tool reference pages.
