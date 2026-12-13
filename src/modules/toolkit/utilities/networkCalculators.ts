import {
  cidrInputSchema,
  dnsRecordTypes,
  publicDomainSchema,
  type DnsRecordType,
} from "@/modules/toolkit/schemas/toolkit.schemas";

export interface SubnetCalculationResult {
  cidr: string;
  inputIp: string;
  prefix: number;
  subnetMask: string;
  wildcardMask: string;
  networkAddress: string;
  broadcastAddress: string;
  firstUsableHost: string;
  lastUsableHost: string;
  totalAddresses: number;
  usableHosts: number;
  addressScope: string;
  binaryNetmask: string;
}

function ipv4ToUint32(ip: string): number {
  const octets = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (octets.length !== 4 || octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) {
    throw new Error("Invalid IPv4 address.");
  }
  const [a = 0, b = 0, c = 0, d = 0] = octets;
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}

function uint32ToIpv4(num: number): string {
  const u = num >>> 0;
  return [
    String((u >>> 24) & 0xff),
    String((u >>> 16) & 0xff),
    String((u >>> 8) & 0xff),
    String(u & 0xff),
  ].join(".");
}

function uint32ToBinaryDotted(num: number): string {
  const u = num >>> 0;
  return [
    ((u >>> 24) & 0xff).toString(2).padStart(8, "0"),
    ((u >>> 16) & 0xff).toString(2).padStart(8, "0"),
    ((u >>> 8) & 0xff).toString(2).padStart(8, "0"),
    (u & 0xff).toString(2).padStart(8, "0"),
  ].join(".");
}

export function classifyIpv4Scope(ipUint: number): string {
  const o1 = (ipUint >>> 24) & 0xff;
  const o2 = (ipUint >>> 16) & 0xff;
  if (o1 === 10 || (o1 === 172 && o2 >= 16 && o2 <= 31) || (o1 === 192 && o2 === 168)) {
    return "Private (RFC 1918)";
  }
  if (o1 === 127) return "Loopback (127.0.0.0/8)";
  if (o1 === 169 && o2 === 254) return "Link-Local (169.254.0.0/16)";
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return "CGNAT / Shared Address Space (RFC 6598)";
  if (o1 >= 224 && o1 <= 239) return "Multicast (224.0.0.0/4)";
  if (o1 >= 240) return "Reserved / Experimental";
  if (o1 === 0) return "This Network (0.0.0.0/8)";
  return "Public Routable Unicast";
}

export function calculateIpv4Subnet(rawCidr: string): SubnetCalculationResult {
  const parsed = cidrInputSchema.safeParse({ cidr: rawCidr });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid IPv4 CIDR block.");
  }

  const parts = parsed.data.cidr.split("/");
  const ipStr = parts[0] ?? "";
  const prefix = Number.parseInt(parts[1] ?? "24", 10);

  const ipUint = ipv4ToUint32(ipStr);
  const maskUint = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const wildcardUint = ~maskUint >>> 0;
  const networkUint = (ipUint & maskUint) >>> 0;
  const broadcastUint = (networkUint | wildcardUint) >>> 0;

  const totalAddresses = 2 ** (32 - prefix);
  let usableHosts = totalAddresses > 2 ? totalAddresses - 2 : 0;
  let firstHostUint = totalAddresses > 2 ? (networkUint + 1) >>> 0 : networkUint;
  let lastHostUint = totalAddresses > 2 ? (broadcastUint - 1) >>> 0 : broadcastUint;

  if (prefix === 31) {
    usableHosts = 2;
    firstHostUint = networkUint;
    lastHostUint = broadcastUint;
  } else if (prefix === 32) {
    usableHosts = 1;
    firstHostUint = networkUint;
    lastHostUint = networkUint;
  }

  return {
    cidr: `${uint32ToIpv4(networkUint)}/${String(prefix)}`,
    inputIp: ipStr,
    prefix,
    subnetMask: uint32ToIpv4(maskUint),
    wildcardMask: uint32ToIpv4(wildcardUint),
    networkAddress: uint32ToIpv4(networkUint),
    broadcastAddress: uint32ToIpv4(broadcastUint),
    firstUsableHost: uint32ToIpv4(firstHostUint),
    lastUsableHost: uint32ToIpv4(lastHostUint),
    totalAddresses,
    usableHosts,
    addressScope: classifyIpv4Scope(networkUint),
    binaryNetmask: uint32ToBinaryDotted(maskUint),
  };
}

export interface IpConversionResult {
  family: "IPv4" | "IPv6";
  normalized: string;
  expandedOrDotted: string;
  compressedOrMapped: string;
  integerOrHex: string;
  binaryRepresentation: string;
  scopeNote: string;
}

export function expandIpv6(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes("::")) {
    const halves = trimmed.split("::");
    if (halves.length > 2) {
      throw new Error("IPv6 address cannot contain more than one '::' compression marker.");
    }
    const left = halves[0] ? halves[0].split(":") : [];
    const right = halves[1] ? halves[1].split(":") : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      throw new Error("Invalid compressed IPv6 segment count.");
    }
    const groups = [...left, ...Array<string>(missing).fill("0"), ...right];
    if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) {
      throw new Error("IPv6 groups must contain 1-4 hexadecimal characters.");
    }
    return groups.map((g) => g.padStart(4, "0")).join(":");
  }

  const groups = trimmed.split(":");
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) {
    throw new Error("Invalid full IPv6 address (expected 8 colon-separated hex groups).");
  }
  return groups.map((g) => g.padStart(4, "0")).join(":");
}

export function compressIpv6(expanded: string): string {
  const groups = expanded.split(":").map((g) => g.replace(/^0+(?=.)/, ""));
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;

  groups.forEach((g, idx) => {
    if (g === "0") {
      if (curStart === -1) curStart = idx;
      curLen += 1;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  });

  if (bestLen < 2) {
    return groups.join(":");
  }
  const before = groups.slice(0, bestStart).join(":");
  const after = groups.slice(bestStart + bestLen).join(":");
  return `${before}::${after}`;
}

export function convertIpAddress(rawInput: string): IpConversionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Enter an IPv4 address, 32-bit decimal/hex integer, or IPv6 address.");
  }

  // Integer input for IPv4
  if (/^\d{1,10}$/.test(trimmed)) {
    const val = Number(trimmed);
    if (!Number.isInteger(val) || val < 0 || val > 0xffffffff) {
      throw new Error("Integer IPv4 value must be between 0 and 4294967295.");
    }
    const dotted = uint32ToIpv4(val);
    return {
      family: "IPv4",
      normalized: dotted,
      expandedOrDotted: dotted,
      compressedOrMapped: `::ffff:${dotted}`,
      integerOrHex: `Decimal ${String(val)} | Hex 0x${val.toString(16).padStart(8, "0").toUpperCase()}`,
      binaryRepresentation: uint32ToBinaryDotted(val),
      scopeNote: classifyIpv4Scope(val),
    };
  }

  // Hex 32-bit IPv4 input
  if (/^0x[0-9a-f]{1,8}$/i.test(trimmed)) {
    const val = Number.parseInt(trimmed, 16) >>> 0;
    const dotted = uint32ToIpv4(val);
    return {
      family: "IPv4",
      normalized: dotted,
      expandedOrDotted: dotted,
      compressedOrMapped: `::ffff:${dotted}`,
      integerOrHex: `Decimal ${String(val)} | Hex 0x${val.toString(16).padStart(8, "0").toUpperCase()}`,
      binaryRepresentation: uint32ToBinaryDotted(val),
      scopeNote: classifyIpv4Scope(val),
    };
  }

  // Dotted IPv4 input
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed)) {
    const val = ipv4ToUint32(trimmed);
    return {
      family: "IPv4",
      normalized: trimmed,
      expandedOrDotted: trimmed,
      compressedOrMapped: `::ffff:${trimmed}`,
      integerOrHex: `Decimal ${String(val)} | Hex 0x${val.toString(16).padStart(8, "0").toUpperCase()}`,
      binaryRepresentation: uint32ToBinaryDotted(val),
      scopeNote: classifyIpv4Scope(val),
    };
  }

  // IPv6 input
  if (trimmed.includes(":")) {
    const expanded = expandIpv6(trimmed);
    const compressed = compressIpv6(expanded);
    const binary = expanded
      .split(":")
      .map((hex) => Number.parseInt(hex, 16).toString(2).padStart(16, "0"))
      .join(":");

    let scopeNote = "Global Unicast / Standard";
    if (compressed === "::1") scopeNote = "IPv6 Loopback (::1/128)";
    else if (compressed === "::") scopeNote = "Unspecified (::/128)";
    else if (/^(fc|fd)/i.test(expanded)) scopeNote = "Unique Local Address (fc00::/7)";
    else if (/^fe[89ab]/i.test(expanded)) scopeNote = "Link-Local Unicast (fe80::/10)";
    else if (/^ff/i.test(expanded)) scopeNote = "Multicast (ff00::/8)";

    return {
      family: "IPv6",
      normalized: compressed,
      expandedOrDotted: expanded,
      compressedOrMapped: compressed,
      integerOrHex: `0x${expanded.replace(/:/g, "").toUpperCase()}`,
      binaryRepresentation: binary,
      scopeNote,
    };
  }

  throw new Error("Unrecognized IP format. Provide IPv4 dotted decimal, 32-bit int/hex, or IPv6.");
}

export interface PortReferenceEntry {
  port: number;
  protocol: "TCP" | "UDP" | "TCP/UDP";
  service: string;
  encryption: "Cleartext" | "Encrypted" | "Mixed / Negotiated";
  summary: string;
  securityConsideration: string;
}

export const COMMON_PORTS_CATALOG: readonly PortReferenceEntry[] = [
  {
    port: 20,
    protocol: "TCP",
    service: "FTP Data",
    encryption: "Cleartext",
    summary: "File Transfer Protocol active data channel.",
    securityConsideration: "Transmits files without encryption; prefer SFTP (22) or FTPS.",
  },
  {
    port: 21,
    protocol: "TCP",
    service: "FTP Control",
    encryption: "Cleartext",
    summary: "FTP command and credential channel.",
    securityConsideration: "Credentials travel in cleartext unless explicit AUTH TLS is enforced.",
  },
  {
    port: 22,
    protocol: "TCP",
    service: "SSH / SFTP / SCP",
    encryption: "Encrypted",
    summary: "Secure Shell remote administration and file transfer.",
    securityConsideration: "Enforce key-based authentication and disable root password logins.",
  },
  {
    port: 23,
    protocol: "TCP",
    service: "Telnet",
    encryption: "Cleartext",
    summary: "Legacy unencrypted remote terminal access.",
    securityConsideration: "Critical eavesdropping risk; replace immediately with SSH.",
  },
  {
    port: 25,
    protocol: "TCP",
    service: "SMTP",
    encryption: "Mixed / Negotiated",
    summary: "Simple Mail Transfer Protocol server-to-server relay.",
    securityConsideration:
      "Inspect STARTTLS downgrade protections, open relay guards, and SPF/DKIM.",
  },
  {
    port: 53,
    protocol: "TCP/UDP",
    service: "DNS",
    encryption: "Cleartext",
    summary: "Domain Name System resolution and zone transfers (AXFR over TCP).",
    securityConsideration: "Restrict AXFR transfers, rate-limit recursion, and use DNSSEC/DoH/DoT.",
  },
  {
    port: 67,
    protocol: "UDP",
    service: "DHCP Server",
    encryption: "Cleartext",
    summary: "Dynamic Host Configuration Protocol address leasing.",
    securityConsideration: "Mitigate rogue DHCP servers via switch DHCP Snooping.",
  },
  {
    port: 80,
    protocol: "TCP",
    service: "HTTP",
    encryption: "Cleartext",
    summary: "Unencrypted Hypertext Transfer Protocol.",
    securityConsideration: "Redirect to HTTPS (443) and enforce HSTS.",
  },
  {
    port: 88,
    protocol: "TCP/UDP",
    service: "Kerberos",
    encryption: "Encrypted",
    summary: "Ticket-based Active Directory and enterprise network authentication.",
    securityConsideration:
      "Defend against Kerberoasting / AS-REP roasting with AES keys and strong SPNs.",
  },
  {
    port: 123,
    protocol: "UDP",
    service: "NTP",
    encryption: "Mixed / Negotiated",
    summary: "Network Time Protocol clock synchronization.",
    securityConsideration:
      "Disable monlist / control queries externally to prevent amplification DDoS.",
  },
  {
    port: 161,
    protocol: "UDP",
    service: "SNMP",
    encryption: "Mixed / Negotiated",
    summary: "Simple Network Management Protocol device monitoring.",
    securityConsideration:
      "SNMPv1/v2c use cleartext community strings; migrate to SNMPv3 authPriv.",
  },
  {
    port: 389,
    protocol: "TCP/UDP",
    service: "LDAP",
    encryption: "Mixed / Negotiated",
    summary: "Lightweight Directory Access Protocol queries.",
    securityConsideration:
      "Require LDAPS (636) or StartTLS + LDAP signing to stop credential relay.",
  },
  {
    port: 443,
    protocol: "TCP/UDP",
    service: "HTTPS / QUIC",
    encryption: "Encrypted",
    summary: "TLS-secured HTTP traffic and HTTP/3 over QUIC (UDP).",
    securityConsideration: "Use TLS 1.2/1.3, strong cipher suites, and validated certificates.",
  },
  {
    port: 445,
    protocol: "TCP",
    service: "SMB",
    encryption: "Mixed / Negotiated",
    summary: "Server Message Block Windows file sharing and RPC transport.",
    securityConsideration: "Never expose externally; enforce SMB signing and disable SMBv1.",
  },
  {
    port: 636,
    protocol: "TCP",
    service: "LDAPS",
    encryption: "Encrypted",
    summary: "LDAP encapsulated over TLS.",
    securityConsideration: "Validate server certificates and enforce channel binding tokens.",
  },
  {
    port: 1433,
    protocol: "TCP",
    service: "Microsoft SQL Server",
    encryption: "Mixed / Negotiated",
    summary: "TDS database listener.",
    securityConsideration: "Segment from public networks and force encrypted connections.",
  },
  {
    port: 3306,
    protocol: "TCP",
    service: "MySQL / MariaDB",
    encryption: "Mixed / Negotiated",
    summary: "Relational database client/server protocol.",
    securityConsideration: "Bind to private interface/localhost and require TLS authentication.",
  },
  {
    port: 3389,
    protocol: "TCP/UDP",
    service: "RDP",
    encryption: "Mixed / Negotiated",
    summary: "Remote Desktop Protocol.",
    securityConsideration: "Require NLA, MFA, and VPN/bastion placement; avoid internet exposure.",
  },
  {
    port: 5432,
    protocol: "TCP",
    service: "PostgreSQL",
    encryption: "Mixed / Negotiated",
    summary: "PostgreSQL wire protocol.",
    securityConsideration:
      "Use SCRAM-SHA-256, `sslmode=verify-full`, and strict `pg_hba.conf` rules.",
  },
  {
    port: 5985,
    protocol: "TCP",
    service: "WinRM (HTTP)",
    encryption: "Mixed / Negotiated",
    summary: "Windows Remote Management WS-Man listener.",
    securityConsideration: "Prefer HTTPS 5986 with Kerberos and restricted administrative subnets.",
  },
  {
    port: 6379,
    protocol: "TCP",
    service: "Redis",
    encryption: "Mixed / Negotiated",
    summary: "In-memory data structure store.",
    securityConsideration:
      "Enable ACL passwords, TLS, and internal network binding to block RCE abuse.",
  },
  {
    port: 8080,
    protocol: "TCP",
    service: "HTTP Alternate / Proxy",
    encryption: "Cleartext",
    summary: "Common web application backend or proxy port.",
    securityConsideration: "Terminate TLS at reverse proxy and restrict direct origin access.",
  },
  {
    port: 9200,
    protocol: "TCP",
    service: "Elasticsearch HTTP",
    encryption: "Mixed / Negotiated",
    summary: "REST/JSON search cluster API.",
    securityConsideration:
      "Enable authentication/RBAC and isolate cluster ports from untrusted hosts.",
  },
  {
    port: 27017,
    protocol: "TCP",
    service: "MongoDB",
    encryption: "Mixed / Negotiated",
    summary: "Document database wire listener.",
    securityConsideration: "Always enforce authentication, TLS, and firewall allowlists.",
  },
];

export interface ParsedDnsRecordLine {
  name: string;
  ttl: string;
  recordClass: string;
  type: string;
  value: string;
  securityNote: string;
}

const DNS_TYPE_SECURITY_NOTES: Record<string, string> = {
  A: "Maps hostname to IPv4 address; verify expected CDN/origin exposure.",
  AAAA: "Maps hostname to IPv6 address; ensure firewall parity between IPv4 and IPv6.",
  CNAME: "Canonical alias; monitor dangling CNAME targets to prevent subdomain takeover.",
  MX: "Mail exchanger priority & host; pair with SPF, DKIM, and DMARC records.",
  TXT: "Arbitrary text often used for SPF (`v=spf1`), DMARC (`_dmarc`), and domain verification.",
  NS: "Authoritative nameserver delegation; verify registrar lock and DNSSEC status.",
  CAA: "Certificate Authority Authorization restricting which CAs may issue certs.",
  SOA: "Start of Authority zone serial and refresh timers.",
};

export function parseDnsZoneLinesLocal(rawText: string): ParsedDnsRecordLine[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith(";") && !line.startsWith("#"));

  const out: ParsedDnsRecordLine[] = [];
  for (const line of lines) {
    const tokens = line.split(/\s+/);
    if (tokens.length < 3) continue;

    // Locate known DNS record type token
    const typeIdx = tokens.findIndex((t) =>
      (dnsRecordTypes as readonly string[]).includes(t.toUpperCase())
    );
    if (typeIdx === -1) continue;

    const rType = (tokens[typeIdx] ?? "").toUpperCase();
    const name = tokens[0] ?? "@";
    const maybeTtl = typeIdx >= 2 && /^\d+$/.test(tokens[1] ?? "") ? (tokens[1] ?? "—") : "—";
    const maybeClass =
      tokens.find((t, idx) => idx > 0 && idx < typeIdx && (t === "IN" || t === "CH")) ?? "IN";
    const value = tokens.slice(typeIdx + 1).join(" ");

    out.push({
      name,
      ttl: maybeTtl,
      recordClass: maybeClass,
      type: rType,
      value,
      securityNote:
        DNS_TYPE_SECURITY_NOTES[rType] ?? "Inspect DNS record ownership and exposure carefully.",
    });
  }
  return out;
}

export interface DohAnswerRecord {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

export interface DohQueryResult {
  domain: string;
  recordType: DnsRecordType;
  status: number;
  adFlag: boolean;
  answers: DohAnswerRecord[];
}

/**
 * Explicit user-triggered public DNS-over-HTTPS query strictly validated against internal hostnames.
 */
export async function queryPublicDnsOverHttps(
  rawDomain: string,
  recordType: DnsRecordType
): Promise<DohQueryResult> {
  const domainCheck = publicDomainSchema.safeParse(rawDomain);
  if (!domainCheck.success) {
    throw new Error(domainCheck.error.issues[0]?.message ?? "Invalid public hostname.");
  }

  const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(
    domainCheck.data
  )}&type=${encodeURIComponent(recordType)}`;

  const response = await fetch(endpoint, {
    headers: { Accept: "application/dns-json" },
  });

  if (!response.ok) {
    throw new Error(`Public DoH resolver returned HTTP ${String(response.status)}.`);
  }

  const json = (await response.json()) as {
    Status?: number;
    AD?: boolean;
    Answer?: DohAnswerRecord[];
  };

  return {
    domain: domainCheck.data,
    recordType,
    status: typeof json.Status === "number" ? json.Status : 0,
    adFlag: Boolean(json.AD),
    answers: Array.isArray(json.Answer) ? json.Answer : [],
  };
}
