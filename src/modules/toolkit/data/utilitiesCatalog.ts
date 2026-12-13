import type { BuiltInUtilityMeta } from "@/modules/toolkit/types/toolkit.types";

/**
 * Authoritative catalog of all 20 built-in CyberNexus utilities.
 * Everything runs locally in browser state except explicit user-triggered public DoH lookups.
 */
export const BUILT_IN_UTILITIES_CATALOG: readonly BuiltInUtilityMeta[] = [
  // 1-4: Networking
  {
    slug: "subnet-calculator",
    title: "Subnet Calculator",
    shortDescription:
      "Calculate IPv4 CIDR network boundaries, subnet/wildcard masks, broadcast addresses, usable host ranges, and RFC address scopes.",
    category: "networking",
    executionType: "browser_utility",
    conceptExplanation:
      "Classless Inter-Domain Routing (CIDR) allocates variable-length network prefixes (/0 through /32) to partition IPv4 networks cleanly and constrain broadcast domains and firewall boundaries.",
    securityNotice:
      "All calculations execute locally in browser memory; zero data leaves the client.",
    limitations: [
      "Computes IPv4 CIDR allocations (/31 point-to-point RFC 3021 and /32 single-host routes handled accurately).",
      "Does not probe routing tables or reachability on external networks.",
    ],
    examples: [
      {
        label: "Corporate internal VLAN",
        inputSummary: "10.20.40.15/24",
        expectedInsight: "Network 10.20.40.0, broadcast 10.20.40.255, 254 usable hosts (RFC 1918).",
      },
      {
        label: "Point-to-point tunnel",
        inputSummary: "172.16.5.2/31",
        expectedInsight: "2 usable endpoints (172.16.5.2 and 172.16.5.3) per RFC 3021.",
      },
    ],
    relatedConcepts: ["CIDR", "Subnetting", "Network Segmentation", "IPv4"],
    searchKeywords: ["cidr", "subnet", "netmask", "wildcard", "ipv4", "network", "broadcast"],
  },
  {
    slug: "ip-converter",
    title: "IP Address Converter",
    shortDescription:
      "Convert IPv4 dotted notation, 32-bit integers, hex/binary, and IPv4-mapped IPv6 addresses, plus expand and compress IPv6 addresses.",
    category: "networking",
    executionType: "browser_utility",
    conceptExplanation:
      "SSRF attackers frequently encode IPv4 destinations as decimal integers, hex literals, or IPv4-mapped IPv6 (`::ffff:127.0.0.1`) to evade naive string allowlists.",
    securityNotice: "Pure client-side bit conversion; does not resolve hostnames over DNS.",
    limitations: [
      "Accepts canonical dotted IPv4, 32-bit unsigned integers, 0x-prefixed hex, or standard/compressed IPv6.",
    ],
    examples: [
      {
        label: "Cloud metadata IPv4 obfuscation check",
        inputSummary: "169.254.169.254",
        expectedInsight: "Decimal 2852039166 / Hex 0xA9FEA9FE — Link-Local Metadata range.",
      },
      {
        label: "IPv6 compression & expansion",
        inputSummary: "2001:db8::1",
        expectedInsight: "Expands cleanly to 2001:0db8:0000:0000:0000:0000:0000:0001.",
      },
    ],
    relatedConcepts: ["IPv4", "IPv6", "SSRF", "URL Parsing"],
    searchKeywords: ["ip", "ipv4", "ipv6", "hex", "binary", "integer", "decimal", "ssrf"],
  },
  {
    slug: "port-reference",
    title: "Port Reference",
    shortDescription:
      "Searchable reference of common TCP/UDP service ports, transport encryption characteristics, and exposure hardening controls.",
    category: "networking",
    executionType: "browser_utility",
    conceptExplanation:
      "Well-known and registered ports (0–1023, 1024–49151) identify standard daemons. Distinguishing cleartext vs. encrypted services informs host firewall and segmentation reviews.",
    securityNotice: "Static reference dataset compiled locally; does not perform port scanning.",
    limitations: [
      "Covers standard well-known/security-critical ports; custom services can bind to arbitrary ports.",
    ],
    examples: [
      {
        label: "Filter Windows SMB",
        inputSummary: "Search `445` or `SMB`",
        expectedInsight:
          "TCP 445 SMB: never expose externally; require SMB signing & disable SMBv1.",
      },
    ],
    relatedConcepts: ["TCP/IP", "Firewall", "SMB", "TLS", "Network Ports"],
    searchKeywords: ["port", "tcp", "udp", "ssh", "smb", "ldap", "rdp", "dns", "https"],
  },
  {
    slug: "dns-lookup",
    title: "DNS Lookup",
    shortDescription:
      "Parse & explain pasted DNS records offline, plus optional user-triggered DNS-over-HTTPS (DoH) lookup for public domains.",
    category: "networking",
    executionType: "browser_with_explicit_network",
    conceptExplanation:
      "DNS records (A, AAAA, CNAME, MX, TXT/SPF/DMARC, NS, CAA) map names to infrastructure and encode mail authentication and CA issuance guardrails.",
    securityNotice:
      "Zone/record parsing runs locally. Clicking 'Run Public DoH Query' sends ONLY the public FQDN and record type to Cloudflare DoH (`cloudflare-dns.com`); localhost, `.local`, `.internal`, and IP literals are blocked.",
    limitations: [
      "Explicit DoH lookup requires internet connectivity and browser access to `cloudflare-dns.com`.",
      "Do not query sensitive internal hostnames; private/local suffixes are blocked by validation.",
    ],
    examples: [
      {
        label: "Offline zone / dig record check",
        inputSummary: 'example.com. 300 IN TXT "v=spf1 -all"',
        expectedInsight: "Explains TXT SPF policy preventing unauthorized mail spoofing.",
      },
    ],
    relatedConcepts: ["DNS", "DNSSEC", "SPF", "DMARC", "Subdomain Takeover"],
    searchKeywords: ["dns", "doh", "spf", "dmarc", "cname", "mx", "txt", "caa", "lookup"],
  },

  // 5-11: Web and API Security
  {
    slug: "http-header-analyzer",
    title: "HTTP Header Analyzer",
    shortDescription:
      "Analyze pasted HTTP response headers for HSTS, CSP, X-Frame-Options, nosniff, cookie flags, and stack fingerprint leaks.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "HTTP security response headers provide defense-in-depth browser enforcement against XSS, clickjacking, MIME sniffing, SSL stripping, and cookie hijacking.",
    securityNotice: "Parses pasted response header text completely locally in the browser.",
    limitations: [
      "Header presence alone does not guarantee secure application behavior; full CSP/CORS semantics require context review.",
    ],
    examples: [
      {
        label: "Audit production API response headers",
        inputSummary: "Strict-Transport-Security + X-Powered-By + Set-Cookie",
        expectedInsight:
          "Highlights strong HSTS while flagging X-Powered-By leakage and missing cookie flags.",
      },
    ],
    relatedConcepts: ["HTTP Security Headers", "Content Security Policy", "HSTS", "Clickjacking"],
    searchKeywords: ["http", "headers", "csp", "hsts", "cookie", "cors", "x-frame-options"],
  },
  {
    slug: "jwt-decoder",
    title: "JWT Decoder",
    shortDescription:
      "Decode Base64URL JSON Web Token headers and claims locally, inspect `exp`/`iat`/`nbf` times, and surface `alg: none` risks without verifying signatures.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "A compact JWS (`header.payload.signature`) stores metadata and claims encoded in Base64URL. Decoding exposes readability to any bearer unless encrypted with JWE.",
    securityNotice:
      "CRITICAL: Decoding does NOT verify cryptographic signatures or authenticity. Never paste live production secrets into untrusted pages; all decoding here stays strictly local in React state.",
    limitations: [
      "Inspects JWS 3-part tokens; does NOT validate HMAC secrets, RSA/ECDSA public keys, issuer, or audience trust.",
    ],
    examples: [
      {
        label: "Inspect unsigned `alg: none` demo token",
        inputSummary: "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0...",
        expectedInsight: "Flags `alg: none` and missing expiration (`exp`) risk.",
      },
    ],
    relatedConcepts: ["JWT", "OAuth 2.0", "OpenID Connect", "Authentication"],
    searchKeywords: ["jwt", "jws", "token", "claims", "bearer", "base64url", "alg none"],
  },
  {
    slug: "url-encoder",
    title: "URL Encoder/Decoder",
    shortDescription:
      "Percent-encode or decode URI strings and individual components, inspect parsed query parameters, and check SSRF destination safety.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "Percent-encoding (`%XX`) safely escapes reserved URI delimiters (`&`, `=`, `/`, `?`). Confusing `encodeURI` vs. `encodeURIComponent` causes parameter pollution and injection bugs.",
    securityNotice: "Processes URLs strictly locally in the browser.",
    limitations: [
      "Double-encoded payloads require multiple decoding passes when analyzing WAF bypasses.",
    ],
    examples: [
      {
        label: "Encode redirect query value",
        inputSummary: "https://example.org/callback?next=/admin&role=user",
        expectedInsight: "Encodes component delimiters cleanly and extracts query key/value pairs.",
      },
    ],
    relatedConcepts: ["URL Encoding", "Open Redirect", "HTTP Parameter Pollution", "XSS"],
    searchKeywords: ["url", "percent", "encode", "decode", "query", "uri"],
  },
  {
    slug: "html-encoder",
    title: "HTML Encoder/Decoder",
    shortDescription:
      "Encode dangerous HTML metacharacters into named or hex entities and decode HTML entities safely without executing markup.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "Context-aware HTML entity output encoding neutralizes untrusted `<`, `>`, `&`, `\"`, and `'` characters before rendering inside HTML elements to prevent Cross-Site Scripting (XSS).",
    securityNotice:
      "Decodes strings purely in JavaScript variables without ever injecting into `innerHTML` or `dangerouslySetInnerHTML`.",
    limitations: [
      "HTML body entity encoding alone is insufficient inside JavaScript string literals or `href` URLs (where `javascript:` schemes require URL allowlisting).",
    ],
    examples: [
      {
        label: "Neutralize script payload",
        inputSummary: '<script>alert("xss")</script>',
        expectedInsight: "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
      },
    ],
    relatedConcepts: ["XSS", "Cross-Site Scripting", "Output Encoding", "Input Sanitization"],
    searchKeywords: ["html", "entity", "xss", "sanitize", "encode", "decode"],
  },
  {
    slug: "http-request-builder",
    title: "HTTP Request Builder",
    shortDescription:
      "Compose validated HTTP requests locally, preview HTTP/1.1 wire text, export `curl` / `fetch()` snippets, and check for SSRF or credential-in-URL pitfalls.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "Structuring method, path, headers, and body clearly reveals content-type mismatches, credential leakage in URLs, and transport encryption gaps.",
    securityNotice:
      "Operates purely locally as a request composer and security linter. Never fires automatic or proxied requests against remote targets.",
    limitations: [
      "Generates HTTP/1.1 preview, `curl`, and `fetch` snippets locally; blocks loopback/private/cloud-metadata URLs via SSRF validation.",
    ],
    examples: [
      {
        label: "Compose JSON POST request",
        inputSummary: "POST https://api.example.org/v1/tokens",
        expectedInsight: "Outputs HTTP/1.1 wire view, quoted `curl` snippet, and `fetch()` sample.",
      },
    ],
    relatedConcepts: ["HTTP", "REST API Security", "SSRF", "curl"],
    searchKeywords: ["http", "request", "curl", "fetch", "api", "rest", "method"],
  },
  {
    slug: "json-formatter",
    title: "JSON Formatter & Validator",
    shortDescription:
      "Validate JSON syntax, pretty-print or minify payloads, measure nesting depth & byte size, and flag `__proto__` / `constructor` keys.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "Strict JSON validation prevents parser differentials and detects prototype-pollution key names (`__proto__`, `constructor`, `prototype`) in untrusted API payloads.",
    securityNotice: "Executes locally via `JSON.parse` without object prototype mutation.",
    limitations: ["Standard RFC 8259 JSON does not support comments (`//`) or trailing commas."],
    examples: [
      {
        label: "Detect prototype pollution key",
        inputSummary: '{"user":"alice","__proto__":{"admin":true}}',
        expectedInsight: "Pretty-prints JSON and alerts on risky key `__proto__`.",
      },
    ],
    relatedConcepts: ["JSON", "Prototype Pollution", "API Validation", "Input Validation"],
    searchKeywords: ["json", "format", "validate", "minify", "prototype pollution", "depth"],
  },
  {
    slug: "regex-tester",
    title: "Regular Expression Tester",
    shortDescription:
      "Test JavaScript regular expressions with safe match highlighting, capture groups, security presets, and ReDoS nested-quantifier warnings.",
    category: "web_api",
    executionType: "browser_utility",
    conceptExplanation:
      "Regular expressions validate identifiers, extract IOCs from logs, and filter text—but poorly designed nested quantifiers expose parsers to Regular Expression Denial of Service (ReDoS).",
    securityNotice:
      "Evaluates expressions locally with sample size capped at 20,000 characters and heuristic nested-quantifier ReDoS warnings.",
    limitations: [
      "Uses JavaScript ECMAScript RegExp semantics (distinct from PCRE or RE2 linear-time engines).",
    ],
    examples: [
      {
        label: "ReDoS nested quantifier detection",
        inputSummary: "(a+)+$",
        expectedInsight: "Warns about catastrophic backtracking risk.",
      },
    ],
    relatedConcepts: ["ReDoS", "Input Validation", "Denial of Service"],
    searchKeywords: ["regex", "regexp", "redos", "backtracking", "pattern", "match"],
  },

  // 12-15: Cryptography and Encoding
  {
    slug: "hash-generator",
    title: "Hash Generator & Identifier",
    shortDescription:
      "Compute cryptographic digests (`SHA-256`, `SHA-384`, `SHA-512`, legacy `SHA-1`) via Web Crypto and identify common hex/MCF hash formats.",
    category: "cryptography",
    executionType: "browser_utility",
    conceptExplanation:
      "Cryptographic hash functions produce deterministic, one-way fixed-size digests for integrity checks—distinct from reversible encryption or plaintext Base64 encoding.",
    securityNotice:
      "Computed entirely via browser Web Crypto (`crypto.subtle.digest`); SHA-1 is labeled legacy/deprecated for collision resistance.",
    limitations: [
      "Fast unkeyed digests (SHA-256/MD5) are unsuitable for password storage; use Argon2id or bcrypt.",
      "Hash identification uses length and modular-prefix heuristics, so equal-length algorithms share candidates.",
    ],
    examples: [
      {
        label: "Generate SHA-256 & identify `$2b$12$...`",
        inputSummary: "CyberNexus",
        expectedInsight:
          "Outputs 64-hex SHA-256 + Base64 digest and identifies bcrypt format cleanly.",
      },
    ],
    relatedConcepts: [
      "Cryptographic Hash Functions",
      "SHA-256",
      "Password Hashing",
      "Data Integrity",
    ],
    searchKeywords: ["hash", "sha256", "sha512", "sha1", "md5", "bcrypt", "argon2", "digest"],
  },
  {
    slug: "base64-codec",
    title: "Base64 Encoder/Decoder",
    shortDescription:
      "Encode and decode UTF-8 strings in standard Base64 or URL-safe Base64URL with decoded hex byte inspection.",
    category: "cryptography",
    executionType: "browser_utility",
    conceptExplanation:
      "Base64 maps arbitrary binary bytes into printable ASCII text. It is a reversible data representation encoding—NOT encryption or obfuscation of secrets.",
    securityNotice: "Never rely on Base64 to hide sensitive values; decoding requires no key.",
    limitations: [
      "Expects UTF-8 text output on decode; raw binary files show replacement bytes if decoded as text.",
    ],
    examples: [
      {
        label: "UTF-8 safe encoding",
        inputSummary: "Zero Trust & PKI",
        expectedInsight: "Produces reversible Base64 and Base64URL outputs.",
      },
    ],
    relatedConcepts: ["Base64", "Encoding vs Encryption", "JWT"],
    searchKeywords: ["base64", "base64url", "encode", "decode", "utf8"],
  },
  {
    slug: "hmac-generator",
    title: "HMAC Generator",
    shortDescription:
      "Generate and compare Hash-based Message Authentication Codes (`HMAC-SHA256`, `384`, `512`) using Web Crypto in browser memory.",
    category: "cryptography",
    executionType: "browser_utility",
    conceptExplanation:
      "HMAC combines a cryptographic hash with a shared secret key to authenticate both integrity and origin of messages or webhook signatures.",
    securityNotice:
      "Secret keys remain exclusively in local JavaScript memory and are never logged or sent remotely.",
    limitations: [
      "Both sender and verifier must protect the symmetric key; use constant-time comparison in production APIs.",
    ],
    examples: [
      {
        label: "Verify webhook signature",
        inputSummary: "payload + secret key -> HMAC-SHA256",
        expectedInsight:
          "Computes Hex and Base64 authentication tags with optional tag match check.",
      },
    ],
    relatedConcepts: ["HMAC", "Message Authentication", "Webhook Security", "API Authentication"],
    searchKeywords: ["hmac", "sha256", "mac", "signature", "webhook", "authentication"],
  },
  {
    slug: "encryption-playground",
    title: "Encryption Playground",
    shortDescription:
      "Practice authenticated symmetric encryption (`AES-256-GCM` with `PBKDF2-SHA256` & random salt/IV) alongside labeled legacy Caesar visualization.",
    category: "cryptography",
    executionType: "browser_utility",
    conceptExplanation:
      "Modern authenticated encryption (AEAD like AES-256-GCM) guarantees both confidentiality and tamper detection using unique IVs—unlike classical shift ciphers.",
    securityNotice:
      "Educational playground using Web Crypto AES-256-GCM (`PBKDF2` 150,000 iterations). Do not rely on ad-hoc passphrases or the Caesar demo for production secrets.",
    limitations: [
      "Ciphertext tampering causes AEAD decryption failure by design (`OperationError`).",
    ],
    examples: [
      {
        label: "Encrypt & decrypt AEAD envelope",
        inputSummary: "Plaintext + passphrase -> v1.aes256gcm.<salt>.<iv>.<ct>",
        expectedInsight:
          "Demonstrates that identical inputs yield different IV/ciphertexts every run.",
      },
    ],
    relatedConcepts: ["AES-GCM", "Authenticated Encryption", "PBKDF2", "Symmetric Cryptography"],
    searchKeywords: ["encrypt", "decrypt", "aes", "gcm", "pbkdf2", "iv", "caesar", "aead"],
  },

  // 16-19: System and File Analysis
  {
    slug: "linux-command-reference",
    title: "Linux Command Reference",
    shortDescription:
      "Categorized Linux command cheat sheet for socket inspection, process trees, permissions auditing, log triage, and capture usage.",
    category: "system_analysis",
    executionType: "browser_utility",
    conceptExplanation:
      "Defensive incident responders rely on core POSIX utilities (`ss`, `lsof`, `ps`, `journalctl`, `sha256sum`, `tcpdump`) to inspect live hosts safely without installing heavy agents.",
    securityNotice: "Read-only documentation reference; does not execute any shell commands.",
    limitations: [
      "Syntax covers standard Linux GNU/systemd tools; flags may vary on BSD, macOS, or BusyBox.",
    ],
    examples: [
      {
        label: "Check listening TCP/UDP ports",
        inputSummary: "ss -tulpn",
        expectedInsight: "Shows process names, PIDs, and listening interfaces.",
      },
    ],
    relatedConcepts: ["Linux Security", "Incident Response", "Least Privilege", "System Auditing"],
    searchKeywords: ["linux", "cli", "bash", "ss", "lsof", "journalctl", "chmod", "tcpdump"],
  },
  {
    slug: "ascii-converter",
    title: "ASCII Converter",
    shortDescription:
      "Translate UTF-8 characters into Decimal, Hexadecimal, Octal, and Binary bytes—or decode spaced hex bytes back to text.",
    category: "system_analysis",
    executionType: "browser_utility",
    conceptExplanation:
      "Low-level protocol debugging, shellcode inspection, and payload analysis require fluid translation between ASCII characters, hex bytes, and binary bits.",
    securityNotice: "Pure client-side character encoding math.",
    limitations: ["Multi-byte UTF-8 glyphs expand into 2–4 hexadecimal bytes."],
    examples: [
      {
        label: "Convert `4D 5A` header hex",
        inputSummary: "4D 5A",
        expectedInsight: 'Decodes to "MZ" (Windows PE/DOS magic prefix).',
      },
    ],
    relatedConcepts: ["ASCII", "Character Encoding", "Binary Representation"],
    searchKeywords: ["ascii", "hex", "binary", "octal", "decimal", "bytes"],
  },
  {
    slug: "file-signature-analyzer",
    title: "File Signature Analyzer",
    shortDescription:
      "Inspect the first 64 header bytes of a local file or pasted hex sequence to identify true file types and spot extension spoofing.",
    category: "system_analysis",
    executionType: "browser_utility",
    conceptExplanation:
      "File extensions can be trivially renamed; inspecting leading magic bytes (`%PDF-`, `PK`, `\\x7fELF`, `MZ`) verifies true container structure before ingestion.",
    securityNotice:
      "Reads only `file.slice(0, 64)` locally in browser memory; never uploads or executes the file.",
    limitations: [
      "Magic-byte prefix checks do not scan deep streams for polyglot payloads or embedded macros.",
    ],
    examples: [
      {
        label: "Detect disguised executable",
        inputSummary: "Hex `4D 5A` named `invoice.pdf`",
        expectedInsight: "Flags extension mismatch warning against PE/EXE signature.",
      },
    ],
    relatedConcepts: [
      "File Upload Security",
      "Magic Bytes",
      "Malware Analysis",
      "Digital Forensics",
    ],
    searchKeywords: ["magic bytes", "file signature", "mime", "elf", "pe", "pdf", "spoofing"],
  },
  {
    slug: "password-entropy-estimator",
    title: "Password Entropy Estimator",
    shortDescription:
      "Estimate character-pool bit entropy, character class diversity, and common pattern warnings ephemerally in browser state.",
    category: "system_analysis",
    executionType: "browser_utility",
    conceptExplanation:
      "Password search space grows exponentially with length (`L * log2(N)`). However, predictable human patterns and breached wordlists drastically shrink real-world guessing cost.",
    securityNotice:
      'Input uses `autoComplete="off"` and stays solely in transient UI state. Entropy estimates theoretical search space only and NEVER guarantees real-world password security.',
    limitations: [
      "Cannot check third-party leaked breach corpuses (e.g., Have I Been Pwned k-anonymity API) in offline mode.",
    ],
    examples: [
      {
        label: "Compare short complex vs long passphrase",
        inputSummary: "P@ss12! vs correct-horse-battery-staple-signal",
        expectedInsight: "Demonstrates why passphrase length outweighs tricky short substitutions.",
      },
    ],
    relatedConcepts: [
      "Password Security",
      "Authentication",
      "NIST SP 800-63B",
      "Credential Stuffing",
    ],
    searchKeywords: ["password", "entropy", "passphrase", "strength", "nist"],
  },

  // 20: Security Analysis
  {
    slug: "pcap-metadata-analyzer",
    title: "PCAP Metadata Analyzer",
    shortDescription:
      "Inspect static `.pcap` / `.pcapng` capture headers, packet counts, capture duration, and Ethernet/IPv4/TCP/UDP flow metadata safely offline.",
    category: "security_analysis",
    executionType: "browser_utility",
    conceptExplanation:
      "Network forensic triage begins with header summaries—protocol ratios, packet sizes, link-layer types, and endpoints—before deep payload disassembly in external tools like Wireshark.",
    securityNotice:
      "Parses only local `ArrayBuffer` headers in the browser (up to 10 MiB / 5,000 packets); executes zero packet payloads and performs no live network sniffing.",
    limitations: [
      "Parses classic libpcap headers/Ethernet/IPv4 frames plus PCAPNG section verification; deep application dissectors require Wireshark or tshark.",
    ],
    examples: [
      {
        label: "Load built-in synthetic sample capture",
        inputSummary: "Click 'Load Safe Sample PCAP'",
        expectedInsight:
          "Displays TCP 443 + UDP 53 packet header summaries locally without needing files.",
      },
    ],
    relatedConcepts: ["Packet Capture", "Network Forensics", "TCP/IP", "Wireshark"],
    searchKeywords: ["pcap", "pcapng", "wireshark", "packet", "forensics", "network analysis"],
  },
];
