import { hexMagicBytesSchema } from "@/modules/toolkit/schemas/toolkit.schemas";

export interface LinuxCommandEntry {
  command: string;
  category: "Permissions & Files" | "Processes & Sockets" | "Logs & Text" | "Network & Crypto";
  summary: string;
  example: string;
  cautionNote: string;
}

export const LINUX_COMMAND_CATALOG: readonly LinuxCommandEntry[] = [
  {
    command: "ss -tulpn",
    category: "Processes & Sockets",
    summary: "List listening TCP/UDP sockets with owning processes.",
    example: "ss -tulpn | grep 5432",
    cautionNote: "Requires sudo/root to display PIDs owned by other system accounts.",
  },
  {
    command: "lsof -i -P -n",
    category: "Processes & Sockets",
    summary: "Show open network connections without DNS/port name resolution.",
    example: "lsof -i :443 -P -n",
    cautionNote: "Useful for identifying unexpected outbound listeners.",
  },
  {
    command: "ps auxf",
    category: "Processes & Sockets",
    summary: "Display full process tree hierarchy across system users.",
    example: "ps auxf | less",
    cautionNote: "Avoid putting secrets in CLI arguments since `ps` exposes cmdlines locally.",
  },
  {
    command: "chmod / stat",
    category: "Permissions & Files",
    summary: "Inspect octal/symbolic modes and restrict sensitive key permissions.",
    example: "chmod 600 ~/.ssh/id_ed25519 && stat -c '%a %U:%G %n' ~/.ssh/id_ed25519",
    cautionNote: "Audit world-writable directories and SUID binaries (`find / -perm -4000`).",
  },
  {
    command: "find",
    category: "Permissions & Files",
    summary: "Locate recently modified files or elevated permission bits.",
    example: "find /var/www -type f -mtime -2 2>/dev/null",
    cautionNote: "Scope searches narrowly on large filesystems to avoid I/O spikes.",
  },
  {
    command: "journalctl",
    category: "Logs & Text",
    summary: "Query systemd structured service and authentication logs.",
    example: "journalctl -u ssh --since '1 hour ago' --no-pager",
    cautionNote: "Look for repeated failed logins and unexpected unit restarts.",
  },
  {
    command: "grep -RniE",
    category: "Logs & Text",
    summary: "Recursive case-insensitive regex search across logs or configs.",
    example: "grep -RniE 'Failed password|Invalid user' /var/log/auth.log",
    cautionNote: "Prefer fixed-string `-F` on untrusted log lines when regex isn't needed.",
  },
  {
    command: "ip addr / ip route",
    category: "Network & Crypto",
    summary: "Inspect network interfaces, link states, and routing tables.",
    example: "ip -br addr show && ip route show",
    cautionNote: "Verifies multi-homed exposure before applying host firewall rules.",
  },
  {
    command: "sha256sum",
    category: "Network & Crypto",
    summary: "Compute and verify SHA-256 file integrity checksums.",
    example: "sha256sum -c SHA256SUMS --ignore-missing",
    cautionNote: "Always verify installer checksums + PGP signatures from official vendor sites.",
  },
  {
    command: "tcpdump",
    category: "Network & Crypto",
    summary: "Capture local interface packet headers into `.pcap` files for Wireshark inspection.",
    example: "tcpdump -i eth0 -nn -c 100 -w capture.pcap port 443",
    cautionNote:
      "Operate strictly on authorized interfaces; captures may include sensitive metadata.",
  },
];

export interface AsciiCharInfo {
  char: string;
  decimal: number;
  hex: string;
  octal: string;
  binary: string;
}

export function textToAsciiTable(input: string): AsciiCharInfo[] {
  const bytes = new TextEncoder().encode(input);
  return Array.from(bytes).map((b) => ({
    char:
      b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : `<0x${b.toString(16).padStart(2, "0")}>`,
    decimal: b,
    hex: b.toString(16).toUpperCase().padStart(2, "0"),
    octal: b.toString(8).padStart(3, "0"),
    binary: b.toString(2).padStart(8, "0"),
  }));
}

export function hexBytesToText(rawHex: string): string {
  const cleaned = rawHex.trim().replace(/[\s:-]/g, "");
  if (!cleaned) return "";
  if (!/^[0-9a-fA-F]+$/.test(cleaned) || cleaned.length % 2 !== 0) {
    throw new Error("Hex string must contain an even number of hexadecimal digits.");
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = Number.parseInt(cleaned.slice(i, i + 2), 16);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export interface FileSignatureDefinition {
  magicHexPrefix: string;
  offsetBytes?: number;
  formatName: string;
  mimeHint: string;
  expectedExtensions: string[];
  securityNote: string;
}

export const FILE_SIGNATURE_CATALOG: readonly FileSignatureDefinition[] = [
  {
    magicHexPrefix: "89504E470D0A1A0A",
    formatName: "PNG Image",
    mimeHint: "image/png",
    expectedExtensions: ["png"],
    securityNote: "Check metadata chunks; attackers sometimes append trailing payloads after IEND.",
  },
  {
    magicHexPrefix: "FFD8FF",
    formatName: "JPEG Image",
    mimeHint: "image/jpeg",
    expectedExtensions: ["jpg", "jpeg"],
    securityNote: "EXIF headers may contain GPS/camera metadata unless stripped on upload.",
  },
  {
    magicHexPrefix: "47494638",
    formatName: "GIF Image",
    mimeHint: "image/gif",
    expectedExtensions: ["gif"],
    securityNote: "Validate image decoding in isolated pipelines.",
  },
  {
    magicHexPrefix: "255044462D",
    formatName: "PDF Document (%PDF-)",
    mimeHint: "application/pdf",
    expectedExtensions: ["pdf"],
    securityNote: "Untrusted PDFs can embed JavaScript actions or external URI triggers.",
  },
  {
    magicHexPrefix: "504B0304",
    formatName: "ZIP / Office OpenXML / JAR Archive",
    mimeHint: "application/zip",
    expectedExtensions: ["zip", "docx", "xlsx", "pptx", "jar", "apk"],
    securityNote:
      "Inspect archive entries against Zip Slip path traversal and decompression bombs.",
  },
  {
    magicHexPrefix: "1F8B",
    formatName: "GZIP Compressed Data",
    mimeHint: "application/gzip",
    expectedExtensions: ["gz", "tgz"],
    securityNote: "Apply decompression size quotas before expanding untrusted archives.",
  },
  {
    magicHexPrefix: "7F454C46",
    formatName: "ELF Executable / Shared Object",
    mimeHint: "application/x-elf",
    expectedExtensions: ["elf", "so", "bin"],
    securityNote:
      "Executable Linux binary — do not execute untrusted ELF files outside isolated sandboxes.",
  },
  {
    magicHexPrefix: "4D5A",
    formatName: "PE / DOS Executable (MZ)",
    mimeHint: "application/vnd.microsoft.portable-executable",
    expectedExtensions: ["exe", "dll", "sys", "efi"],
    securityNote: "Windows PE executable — verify PE sections safely in static analysis tools.",
  },
  {
    magicHexPrefix: "53514C69746520666F726D6174203300",
    formatName: "SQLite 3 Database",
    mimeHint: "application/vnd.sqlite3",
    expectedExtensions: ["sqlite", "db", "sqlite3"],
    securityNote: "Common forensic artifact location (browser history, app local state).",
  },
  {
    magicHexPrefix: "D4C3B2A1",
    formatName: "PCAP Packet Capture (Little-Endian)",
    mimeHint: "application/vnd.tcpdump.pcap",
    expectedExtensions: ["pcap"],
    securityNote: "Static packet capture format; inspect via PCAP Metadata Analyzer or Wireshark.",
  },
  {
    magicHexPrefix: "A1B2C3D4",
    formatName: "PCAP Packet Capture (Big-Endian)",
    mimeHint: "application/vnd.tcpdump.pcap",
    expectedExtensions: ["pcap"],
    securityNote: "Static packet capture format; inspect via PCAP Metadata Analyzer or Wireshark.",
  },
  {
    magicHexPrefix: "0A0D0D0A",
    formatName: "PCAPNG Next-Gen Packet Capture",
    mimeHint: "application/x-pcapng",
    expectedExtensions: ["pcapng"],
    securityNote: "Enhanced block-based capture format supported by Wireshark.",
  },
];

export interface FileSignatureAnalysisResult {
  normalizedHex: string;
  matches: FileSignatureDefinition[];
  extensionMismatchWarning: string | null;
}

export function analyzeFileSignatureHex(
  rawHex: string,
  declaredFileName?: string
): FileSignatureAnalysisResult {
  const parsed = hexMagicBytesSchema.safeParse(rawHex);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid hexadecimal magic bytes.");
  }

  const hex = parsed.data;
  const matches = FILE_SIGNATURE_CATALOG.filter((sig) => hex.startsWith(sig.magicHexPrefix));

  let extensionMismatchWarning: string | null = null;
  if (declaredFileName && declaredFileName.includes(".") && matches.length > 0) {
    const ext = declaredFileName.split(".").pop()?.toLowerCase() ?? "";
    const topMatch = matches[0];
    if (ext && topMatch && !topMatch.expectedExtensions.includes(ext)) {
      extensionMismatchWarning = `Declared extension ".${ext}" does not match detected magic header "${topMatch.formatName}" (potential extension spoofing).`;
    }
  }

  return {
    normalizedHex: hex,
    matches,
    extensionMismatchWarning,
  };
}

export interface PasswordEntropyResult {
  length: number;
  poolSize: number;
  estimatedBits: number;
  strengthCategory: "Very Weak" | "Weak" | "Moderate" | "Strong (High Search Space)";
  characterClasses: {
    lowercase: boolean;
    uppercase: boolean;
    digits: boolean;
    symbols: boolean;
  };
  warnings: string[];
  disclaimer: string;
}

const COMMON_WEAK_SUBSTRINGS = ["password", "qwerty", "admin", "123456", "letmein", "welcome"];

/**
 * Estimates character-pool search space locally. Never persists or transmits the password.
 */
export function estimatePasswordEntropy(candidate: string): PasswordEntropyResult {
  const length = candidate.length;
  const hasLower = /[a-z]/.test(candidate);
  const hasUpper = /[A-Z]/.test(candidate);
  const hasDigits = /\d/.test(candidate);
  const hasSymbols = /[^A-Za-z0-9]/.test(candidate);

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigits) poolSize += 10;
  if (hasSymbols) poolSize += 33;

  const warnings: string[] = [];
  const lowerCandidate = candidate.toLowerCase();
  if (length < 12 && length > 0) {
    warnings.push("Shorter than 12 characters; NIST SP 800-63B emphasizes passphrase length.");
  }
  if (COMMON_WEAK_SUBSTRINGS.some((word) => lowerCandidate.includes(word))) {
    warnings.push(
      "Contains a well-known dictionary pattern commonly targeted first in guessing attacks."
    );
  }
  if (/(.)\1{2,}/.test(candidate)) {
    warnings.push("Contains repeated identical characters, reducing effective unpredictability.");
  }

  // Raw pool entropy minus minor heuristic penalty when common weak pattern appears
  let estimatedBits =
    poolSize > 0 && length > 0 ? Math.round(length * Math.log2(poolSize) * 10) / 10 : 0;
  if (COMMON_WEAK_SUBSTRINGS.some((word) => lowerCandidate.includes(word))) {
    estimatedBits = Math.max(0, Math.round(estimatedBits * 0.45 * 10) / 10);
  }

  let strengthCategory: PasswordEntropyResult["strengthCategory"] = "Very Weak";
  if (estimatedBits >= 75) strengthCategory = "Strong (High Search Space)";
  else if (estimatedBits >= 55) strengthCategory = "Moderate";
  else if (estimatedBits >= 35) strengthCategory = "Weak";

  return {
    length,
    poolSize,
    estimatedBits,
    strengthCategory,
    characterClasses: {
      lowercase: hasLower,
      uppercase: hasUpper,
      digits: hasDigits,
      symbols: hasSymbols,
    },
    warnings,
    disclaimer:
      "Entropy estimates theoretical character-pool search space only. They do NOT guarantee security against breached credential wordlists, targeted social engineering, or credential reuse.",
  };
}

export interface PcapPacketSummary {
  index: number;
  timestampIso: string;
  capturedLength: number;
  originalLength: number;
  protocolSummary: string;
}

export interface PcapMetadataResult {
  format: string;
  endianness: "Little-Endian" | "Big-Endian";
  version: string;
  snaplen: number;
  linkTypeLabel: string;
  packetCount: number;
  minPacketBytes: number;
  maxPacketBytes: number;
  totalCapturedBytes: number;
  durationSeconds: number;
  protocolCounts: Record<string, number>;
  samplePackets: PcapPacketSummary[];
}

const LINK_TYPE_NAMES: Record<number, string> = {
  1: "Ethernet (DLT_EN10MB)",
  101: "Raw IP (DLT_RAW)",
  105: "IEEE 802.11 Wireless (DLT_IEEE802_11)",
  113: "Linux Cooked Capture (DLT_LINUX_SLL)",
};

function inspectEthernetIpv4Summary(frame: Uint8Array): string {
  if (frame.length < 14) return "Truncated Frame";
  const etherType = ((frame[12] ?? 0) << 8) | (frame[13] ?? 0);
  if (etherType === 0x0806) return "ARP";
  if (etherType === 0x86dd) return "IPv6";
  if (etherType !== 0x0800) return `EtherType 0x${etherType.toString(16).padStart(4, "0")}`;
  if (frame.length < 34) return "IPv4 (Truncated)";

  const proto = frame[23] ?? 0;
  const ihl = ((frame[14] ?? 0x45) & 0x0f) * 4;
  const srcIp = `${String(frame[26] ?? 0)}.${String(frame[27] ?? 0)}.${String(frame[28] ?? 0)}.${String(frame[29] ?? 0)}`;
  const dstIp = `${String(frame[30] ?? 0)}.${String(frame[31] ?? 0)}.${String(frame[32] ?? 0)}.${String(frame[33] ?? 0)}`;

  const l4Offset = 14 + ihl;
  if ((proto === 6 || proto === 17) && frame.length >= l4Offset + 4) {
    const srcPort = ((frame[l4Offset] ?? 0) << 8) | (frame[l4Offset + 1] ?? 0);
    const dstPort = ((frame[l4Offset + 2] ?? 0) << 8) | (frame[l4Offset + 3] ?? 0);
    const l4Name = proto === 6 ? "TCP" : "UDP";
    return `${l4Name} ${srcIp}:${String(srcPort)} -> ${dstIp}:${String(dstPort)}`;
  }
  if (proto === 1) return `ICMP ${srcIp} -> ${dstIp}`;
  return `IPv4 proto=${String(proto)} ${srcIp} -> ${dstIp}`;
}

/**
 * Safely inspects static PCAP / PCAPNG header & packet length metadata in the browser without
 * executing packet payloads or making network calls.
 */
export function parsePcapMetadata(buffer: ArrayBuffer): PcapMetadataResult {
  if (buffer.byteLength < 24) {
    throw new Error("File is too small (< 24 bytes) to be a valid PCAP capture.");
  }

  const view = new DataView(buffer);
  const magicLE = view.getUint32(0, true);

  if (magicLE === 0x0a0d0d0a) {
    // PCAPNG Section Header Block basic structural metadata
    return {
      format: "PCAPNG (Section Header Block)",
      endianness: "Little-Endian",
      version: "1.0 (PCAPNG)",
      snaplen: 0,
      linkTypeLabel: "PCAPNG Multi-Interface Capture",
      packetCount: 0,
      minPacketBytes: buffer.byteLength,
      maxPacketBytes: buffer.byteLength,
      totalCapturedBytes: buffer.byteLength,
      durationSeconds: 0,
      protocolCounts: { "PCAPNG File (Section Header Verified)": 1 },
      samplePackets: [],
    };
  }

  let littleEndian: boolean;
  let nanos = false;
  if (magicLE === 0xa1b2c3d4) {
    littleEndian = true;
  } else if (magicLE === 0xd4c3b2a1) {
    littleEndian = false;
  } else if (magicLE === 0xa1b23c4d) {
    littleEndian = true;
    nanos = true;
  } else if (magicLE === 0x4d3cb2a1) {
    littleEndian = false;
    nanos = true;
  } else {
    throw new Error(
      "Unrecognized capture magic bytes (expected classic libpcap or pcapng header)."
    );
  }

  const vMajor = view.getUint16(4, littleEndian);
  const vMinor = view.getUint16(6, littleEndian);
  const snaplen = view.getUint32(16, littleEndian);
  const network = view.getUint32(20, littleEndian);

  let offset = 24;
  let packetCount = 0;
  let minBytes = Number.POSITIVE_INFINITY;
  let maxBytes = 0;
  let totalBytes = 0;
  let firstTs = -1;
  let lastTs = -1;
  const protocolCounts: Record<string, number> = {};
  const samplePackets: PcapPacketSummary[] = [];

  while (offset + 16 <= buffer.byteLength && packetCount < 5000) {
    const tsSec = view.getUint32(offset, littleEndian);
    const tsSub = view.getUint32(offset + 4, littleEndian);
    const inclLen = view.getUint32(offset + 8, littleEndian);
    const origLen = view.getUint32(offset + 12, littleEndian);
    offset += 16;

    if (inclLen > 262_144 || offset + inclLen > buffer.byteLength) {
      break;
    }

    const tsExact = tsSec + tsSub / (nanos ? 1e9 : 1e6);
    if (firstTs < 0) firstTs = tsExact;
    lastTs = tsExact;

    const frameBytes = new Uint8Array(buffer, offset, inclLen);
    const summary =
      network === 1 ? inspectEthernetIpv4Summary(frameBytes) : `LinkType ${String(network)}`;
    const protoKey = summary.split(" ")[0] ?? "Other";
    protocolCounts[protoKey] = (protocolCounts[protoKey] ?? 0) + 1;

    packetCount += 1;
    minBytes = Math.min(minBytes, inclLen);
    maxBytes = Math.max(maxBytes, inclLen);
    totalBytes += inclLen;

    if (samplePackets.length < 50) {
      samplePackets.push({
        index: packetCount,
        timestampIso: new Date(tsExact * 1000).toISOString(),
        capturedLength: inclLen,
        originalLength: origLen,
        protocolSummary: summary,
      });
    }

    offset += inclLen;
  }

  return {
    format: nanos ? "Classic PCAP (Nanosecond)" : "Classic PCAP (Microsecond)",
    endianness: littleEndian ? "Little-Endian" : "Big-Endian",
    version: `${String(vMajor)}.${String(vMinor)}`,
    snaplen,
    linkTypeLabel: LINK_TYPE_NAMES[network] ?? `Link-Layer Type ${String(network)}`,
    packetCount,
    minPacketBytes: packetCount > 0 ? minBytes : 0,
    maxPacketBytes: maxBytes,
    totalCapturedBytes: totalBytes,
    durationSeconds:
      firstTs >= 0 && lastTs >= firstTs ? Math.round((lastTs - firstTs) * 1000) / 1000 : 0,
    protocolCounts,
    samplePackets,
  };
}

/**
 * Generates an offline synthetic 2-packet Ethernet/IPv4/TCP+UDP sample PCAP ArrayBuffer for demonstration.
 */
export function buildSyntheticSamplePcap(): ArrayBuffer {
  // 24-byte global header + 2 tiny synthetic records (Ethernet+IPv4+TCP SYN 443, Ethernet+IPv4+UDP 53)
  const pkt1Frame = new Uint8Array([
    0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0x08, 0x00, 0x45, 0x00,
    0x00, 0x28, 0x00, 0x01, 0x00, 0x00, 0x40, 0x06, 0x00, 0x00, 192, 0, 2, 10, 198, 51, 100, 20,
    0xc0, 0x01, 0x01, 0xbb, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x50, 0x02,
  ]);
  const pkt2Frame = new Uint8Array([
    0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0x08, 0x00, 0x45, 0x00,
    0x00, 0x24, 0x00, 0x02, 0x00, 0x00, 0x40, 0x11, 0x00, 0x00, 192, 0, 2, 10, 198, 51, 100, 53,
    0xd4, 0x31, 0x00, 0x35, 0x00, 0x10, 0x00, 0x00,
  ]);

  const totalLen = 24 + 16 + pkt1Frame.length + 16 + pkt2Frame.length;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // Classic microsecond little-endian magic 0xa1b2c3d4
  view.setUint32(0, 0xa1b2c3d4, true);
  view.setUint16(4, 2, true);
  view.setUint16(6, 4, true);
  view.setUint32(16, 65535, true);
  view.setUint32(20, 1, true); // Ethernet

  let cursor = 24;
  const baseSec = 1764800000;
  view.setUint32(cursor, baseSec, true);
  view.setUint32(cursor + 4, 100000, true);
  view.setUint32(cursor + 8, pkt1Frame.length, true);
  view.setUint32(cursor + 12, pkt1Frame.length, true);
  bytes.set(pkt1Frame, cursor + 16);
  cursor += 16 + pkt1Frame.length;

  view.setUint32(cursor, baseSec + 2, true);
  view.setUint32(cursor + 4, 350000, true);
  view.setUint32(cursor + 8, pkt2Frame.length, true);
  view.setUint32(cursor + 12, pkt2Frame.length, true);
  bytes.set(pkt2Frame, cursor + 16);

  return buf;
}
