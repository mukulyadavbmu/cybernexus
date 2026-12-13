import type { ExternalToolEntry } from "@/modules/toolkit/types/toolkit.types";

/**
 * Curated directory of 26 external cybersecurity tools across 7 categories.
 * Every entry preserves official website & documentation links, verified OS support,
 * non-misleading execution boundaries, and related CyberNexus knowledge concepts.
 */
export const EXTERNAL_TOOLS_CATALOG: readonly ExternalToolEntry[] = [
  // Web & Application Security
  {
    slug: "burp-suite",
    name: "Burp Suite",
    category: "web_application",
    executionType: "external_tool",
    shortDescription:
      "Industry-standard intercepting HTTP/HTTPS proxy and web application security testing workbench by PortSwigger.",
    primaryPurpose:
      "Intercept, inspect, replay, and fuzz HTTP/WebSocket traffic during authorized web and API security assessments.",
    practicalApplications: [
      "Manual interception of authenticated browser requests and parameter tampering checks.",
      "Replaying API payloads in Repeater to test access control boundaries (IDOR/BOLA).",
      "Inspecting TLS/HTTP header configuration and cookie attributes.",
    ],
    officialWebsiteUrl: "https://portswigger.net/burp",
    officialDocsUrl: "https://portswigger.net/burp/documentation",
    license: "Proprietary (Community Edition free; Professional/Enterprise commercial)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux"],
    installationGuidance: [
      {
        method: "Official Installer / Kali Package",
        commandOrSteps:
          "Download the official platform installer from PortSwigger, or install Community Edition on Kali Linux via `sudo apt install burpsuite`.",
      },
    ],
    usageExamples: [
      {
        title: "Use built-in Chromium browser",
        command: "Proxy -> Intercept -> Open Browser",
        notes:
          "Avoids system-wide CA installation when scoping tests strictly to authorized targets.",
      },
    ],
    configurationNotes: [
      "Install PortSwigger CA only inside an isolated testing browser profile.",
      "Always configure Target Scope rules before passive/active testing to avoid third-party traffic.",
    ],
    limitationsAndWarnings: [
      "External desktop Java application; does NOT execute inside CyberNexus.",
      "Community Edition throttles Intruder and omits automated scanner features.",
    ],
    relatedConcepts: [
      "Web Security",
      "HTTP",
      "XSS",
      "Broken Object Level Authorization",
      "OWASP Top 10",
    ],
    searchKeywords: ["burp", "proxy", "intercept", "web", "api", "portswigger"],
  },
  {
    slug: "owasp-zap",
    name: "OWASP ZAP",
    category: "web_application",
    executionType: "external_tool",
    shortDescription:
      "Open-source web application security scanner and intercepting proxy maintained under the Checkmarx/OWASP ecosystem.",
    primaryPurpose:
      "Automated and manual dynamic application security testing (DAST) in local labs and CI/CD staging pipelines.",
    practicalApplications: [
      "Running baseline passive scans against staging environments.",
      "Intercepting and scripting authentication workflows during app reviews.",
    ],
    officialWebsiteUrl: "https://www.zaproxy.org/",
    officialDocsUrl: "https://www.zaproxy.org/docs/",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux", "Docker"],
    installationGuidance: [
      {
        method: "Docker Baseline Container",
        commandOrSteps: "docker pull ghcr.io/zaproxy/zaproxy:stable",
      },
      {
        method: "macOS / Windows",
        commandOrSteps:
          "Install cross-platform packages via zaproxy.org/download/ or `brew install --cask zap`.",
      },
    ],
    usageExamples: [
      {
        title: "CI baseline passive scan against authorized staging app",
        command:
          "docker run --rm ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://staging.example.invalid",
        notes: "Passive scan does not execute active attacks against production.",
      },
    ],
    configurationNotes: [
      "Define Context and Authentication session rules to crawl authenticated API endpoints accurately.",
    ],
    limitationsAndWarnings: [
      "Runs outside CyberNexus as an external JVM/Docker tool.",
      "Never aim active DAST scans at systems you do not own or hold written authorization to test.",
    ],
    relatedConcepts: ["OWASP Top 10", "DAST", "XSS", "SQL Injection"],
    searchKeywords: ["zap", "owasp", "dast", "proxy", "web scanner"],
  },
  {
    slug: "nmap",
    name: "Nmap",
    category: "web_application",
    executionType: "external_tool",
    shortDescription:
      "Network Mapper utility for authorized host discovery, TCP/UDP port inventory, and service version fingerprinting.",
    primaryPurpose:
      "Audit exposed network attack surface, verify firewall rulesets, and fingerprint service banners.",
    practicalApplications: [
      "Verifying which ports and TLS versions are reachable across network segments.",
      "Validating firewall rule changes during server hardening.",
    ],
    officialWebsiteUrl: "https://nmap.org/",
    officialDocsUrl: "https://nmap.org/book/man.html",
    license: "NPSL (Nmap Public Source License)",
    supportedOperatingSystems: ["Linux", "Windows", "macOS", "BSD"],
    installationGuidance: [
      {
        method: "Linux / macOS Package Manager",
        commandOrSteps: "sudo apt install nmap   # or: brew install nmap",
      },
    ],
    usageExamples: [
      {
        title: "Check TLS ciphers & top TCP ports on authorized host",
        command: "nmap -sV --script ssl-enum-ciphers -p 22,80,443 192.0.2.10",
        notes: "Operates only against explicitly authorized target IPs.",
      },
    ],
    configurationNotes: [
      "SYN scans (`-sS`) require raw socket privileges (`sudo`), whereas TCP connect scans (`-sT`) run unprivileged.",
    ],
    limitationsAndWarnings: [
      "Does NOT execute in CyberNexus; CyberNexus prohibits unrestricted server-side scanning.",
      "Unauthorized port scanning may violate laws and cloud acceptable-use policies.",
    ],
    relatedConcepts: ["Network Discovery", "TCP/IP", "Firewall", "TLS"],
    searchKeywords: ["nmap", "port", "discovery", "network", "tls", "banner"],
  },

  // Network Analysis
  {
    slug: "wireshark",
    name: "Wireshark",
    category: "network_analysis",
    executionType: "external_tool",
    shortDescription:
      "World's foremost open-source network protocol analyzer for deep interactive packet inspection.",
    primaryPurpose:
      "Capture and dissect hundreds of L2–L7 protocols interactively across `.pcap`/`.pcapng` files.",
    practicalApplications: [
      "Reconstructing TLS handshakes, DNS queries, SMB exchanges, and HTTP streams.",
      "Investigating incident packet captures during network forensics.",
    ],
    officialWebsiteUrl: "https://www.wireshark.org/",
    officialDocsUrl: "https://www.wireshark.org/docs/",
    license: "GPLv2 (Open Source)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux"],
    installationGuidance: [
      {
        method: "Package Manager / Installer",
        commandOrSteps: "sudo apt install wireshark   # or: brew install --cask wireshark",
      },
    ],
    usageExamples: [
      {
        title: "Display filter for TLS handshakes or DNS errors",
        command: "tshark -r capture.pcap -Y 'tls.handshake.type == 1 || dns.flags.rcode != 0'",
        notes:
          "Pairs with CyberNexus's built-in browser PCAP Metadata Analyzer for initial triage.",
      },
    ],
    configurationNotes: [
      "Add your non-root user to the `wireshark` group on Linux rather than running the GUI as root.",
    ],
    limitationsAndWarnings: [
      "External native desktop application; does not capture interfaces from CyberNexus.",
      "Disable external name resolution when inspecting untrusted forensic captures to prevent DNS leaks.",
    ],
    relatedConcepts: ["Packet Capture", "Network Forensics", "TCP/IP", "TLS", "DNS"],
    searchKeywords: ["wireshark", "tshark", "pcap", "packet", "dissector", "forensics"],
  },
  {
    slug: "netcat",
    name: "Netcat (Ncat / OpenBSD nc)",
    category: "network_analysis",
    executionType: "external_tool",
    shortDescription:
      "Lightweight networking utility for reading and writing arbitrary TCP/UDP connections cleanly from scripts or terminals.",
    primaryPurpose:
      "Verify socket reachability, inspect raw protocol banners, and transfer test streams across authorized hosts.",
    practicalApplications: [
      "Testing firewall port connectivity cleanly (`nc -vz host port`).",
      "Debugging plaintext protocol responses such as SMTP or HTTP status lines.",
    ],
    officialWebsiteUrl: "https://nmap.org/ncat/",
    officialDocsUrl: "https://nmap.org/book/ncat-man.html",
    license: "OpenBSD BSD / NPSL (Ncat)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows (via Ncat)"],
    installationGuidance: [
      {
        method: "System Package",
        commandOrSteps: "sudo apt install netcat-openbsd ncat",
      },
    ],
    usageExamples: [
      {
        title: "Verify TCP connectivity without sending data",
        command: "nc -vz 192.0.2.10 443",
        notes: "Confirms TCP three-way handshake connectivity safely.",
      },
    ],
    configurationNotes: [
      "Prefer Ncat (`--ssl`) over legacy netcat variants when TLS transport wrapping is required.",
    ],
    limitationsAndWarnings: [
      "External CLI utility; standard TCP traffic is unencrypted unless wrapped with TLS (`ncat --ssl`).",
    ],
    relatedConcepts: ["TCP/IP", "Sockets", "Network Troubleshooting"],
    searchKeywords: ["netcat", "nc", "ncat", "tcp", "udp", "socket"],
  },
  {
    slug: "kismet",
    name: "Kismet",
    category: "network_analysis",
    executionType: "external_tool",
    shortDescription:
      "Passive wireless network & RF sniffer, IDS, and wardriving sensor supporting Wi-Fi, Bluetooth, and SDR feeds.",
    primaryPurpose:
      "Passively detect rogue access points, hidden SSIDs, and wireless client probe activity in authorized environments.",
    practicalApplications: [
      "Wireless site audits and rogue AP monitoring across enterprise facilities.",
      "Logging encrypted PCAPNG frames with monitor-mode adapters.",
    ],
    officialWebsiteUrl: "https://www.kismetwireless.net/",
    officialDocsUrl: "https://www.kismetwireless.net/docs/",
    license: "GPLv2 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS (limited)", "OpenWrt"],
    installationGuidance: [
      {
        method: "Official Kismet Repositories",
        commandOrSteps: "Follow official APT repo steps at kismetwireless.net/packages/.",
      },
    ],
    usageExamples: [
      {
        title: "Launch Kismet web sensor on local authorized host",
        command: "kismet -c wlan0mon",
        notes: "Requires wireless NIC capable of monitor mode.",
      },
    ],
    configurationNotes: [
      "Keep Kismet UI bound strictly to `127.0.0.1` and protect login credentials in `~/.kismet/`.",
    ],
    limitationsAndWarnings: [
      "Requires dedicated local hardware adapters in monitor mode; cannot run inside CyberNexus.",
    ],
    relatedConcepts: ["Wireless Security", "WPA3", "Network Monitoring"],
    searchKeywords: ["kismet", "wifi", "wireless", "bluetooth", "rogue ap", "rf"],
  },
  {
    slug: "aircrack-ng",
    name: "Aircrack-ng",
    category: "network_analysis",
    executionType: "external_tool",
    shortDescription:
      "Suite of wireless auditing tools focusing on IEEE 802.11 packet capture monitoring and passphrase strength auditing.",
    primaryPurpose:
      "Evaluate Wi-Fi WPA/WPA2/WPA3 PSK resilience and monitor wireless interface encryption posture in authorized labs.",
    practicalApplications: [
      "Auditing enterprise guest/PSK Wi-Fi passphrases offline in lab captures.",
      "Verifying wireless adapter injection and monitor-mode capabilities.",
    ],
    officialWebsiteUrl: "https://www.aircrack-ng.org/",
    officialDocsUrl: "https://www.aircrack-ng.org/doku.php",
    license: "GPLv2 (Open Source)",
    supportedOperatingSystems: ["Linux", "Windows", "macOS", "BSD"],
    installationGuidance: [
      {
        method: "Linux Package Manager",
        commandOrSteps: "sudo apt install aircrack-ng",
      },
    ],
    usageExamples: [
      {
        title: "Check compatible wireless adapter status",
        command: "airmon-ng",
        notes: "Inspects driver compatibility cleanly before capturing authorized lab frames.",
      },
    ],
    configurationNotes: [
      "Prefer WPA3-SAE and WPA2-Enterprise (802.1X) to eliminate offline PSK capture risks.",
    ],
    limitationsAndWarnings: [
      "External hardware-dependent tool; active deauthentication outside owned test networks is strictly unlawful.",
    ],
    relatedConcepts: ["Wireless Security", "WPA2", "WPA3", "802.1X"],
    searchKeywords: ["aircrack", "wifi", "802.11", "wpa", "wireless"],
  },

  // Reverse Engineering and Digital Forensics
  {
    slug: "ghidra",
    name: "Ghidra",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Software reverse engineering (SRE) framework developed by NSA Research featuring disassembly, decompilation, and scripting.",
    primaryPurpose:
      "Analyze compiled binaries across x86/ARM/MIPS architectures safely via static disassembly and C-like decompilation.",
    practicalApplications: [
      "Auditing firmware binaries and malware control flows statically.",
      "Identifying memory safety flaws and stripped binary symbol structures.",
    ],
    officialWebsiteUrl: "https://ghidra-sre.org/",
    officialDocsUrl: "https://ghidra-sre.org/InstallationGuide.html",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux (JDK 17/21 required)"],
    installationGuidance: [
      {
        method: "Official Release Archive",
        commandOrSteps:
          "Install OpenJDK 17/21, extract the official release zip from ghidra-sre.org, and run `./ghidraRun`.",
      },
    ],
    usageExamples: [
      {
        title: "Headless static analysis batch",
        command: "./support/analyzeHeadless /tmp/proj DemoProj -import ./sample.bin",
        notes: "Runs static disassembly headless without executing the target binary.",
      },
    ],
    configurationNotes: [
      "Enable PDB/DWARF symbol loading only from trusted paths inside an isolated VM.",
    ],
    limitationsAndWarnings: [
      "Standalone Java desktop workstation tool; keep unknown binaries inside disconnected analysis VMs.",
    ],
    relatedConcepts: [
      "Reverse Engineering",
      "Static Analysis",
      "Binary Exploitation",
      "ELF",
      "PE Format",
    ],
    searchKeywords: ["ghidra", "decompiler", "disassembler", "binary", "reverse engineering"],
  },
  {
    slug: "ida-free",
    name: "IDA Free",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Free non-commercial edition of Hex-Rays Interactive Disassembler supporting x86/x64 disassembly and cloud decompilation.",
    primaryPurpose:
      "Inspect assembly control-flow graphs, cross-references, and decompiled functions of binary executables.",
    practicalApplications: [
      "Studying compiler calling conventions and x64 disassembly graphs.",
      "Analyzing non-commercial research binaries in static labs.",
    ],
    officialWebsiteUrl: "https://hex-rays.com/ida-free/",
    officialDocsUrl: "https://docs.hex-rays.com/",
    license: "Proprietary Freeware (non-commercial license terms apply)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux"],
    installationGuidance: [
      {
        method: "Official Installer",
        commandOrSteps: "Download the platform installer directly from hex-rays.com/ida-free/.",
      },
    ],
    usageExamples: [
      {
        title: "Open binary interactively",
        command: "ida64 ./target_binary",
        notes: "Generates `.i64` analysis database without executing binary instructions.",
      },
    ],
    configurationNotes: [
      "Review Hex-Rays cloud decompiler privacy settings before uploading confidential/proprietary samples.",
    ],
    limitationsAndWarnings: [
      "External commercial/freeware desktop binary tool; IDA Free limits supported architectures compared to IDA Pro.",
    ],
    relatedConcepts: ["Reverse Engineering", "Assembly", "Static Analysis"],
    searchKeywords: ["ida", "hex-rays", "disassembler", "x64", "reverse engineering"],
  },
  {
    slug: "gdb",
    name: "GDB (GNU Debugger)",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Standard GNU source- and assembly-level debugger for inspecting registers, memory, stack frames, and crash dumps.",
    primaryPurpose:
      "Debug compiled C/C++/Rust binaries dynamically, trace crashes, and analyze memory protections (ASLR, NX, Canaries).",
    practicalApplications: [
      "Diagnosing segmentation faults and inspecting call stacks in local builds.",
      "Debugging kernel/firmware targets remotely over gdbserver.",
    ],
    officialWebsiteUrl: "https://www.sourceware.org/gdb/",
    officialDocsUrl: "https://sourceware.org/gdb/documentation/",
    license: "GPLv3 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows (MinGW/WSL)", "BSD"],
    installationGuidance: [
      {
        method: "System Package",
        commandOrSteps: "sudo apt install gdb",
      },
    ],
    usageExamples: [
      {
        title: "Analyze core dump safely without live execution",
        command: "gdb ./app ./core.dump -ex 'bt full' -ex quit",
        notes: "Inspects stack traces of crashed processes post-mortem.",
      },
    ],
    configurationNotes: [
      "Avoid loading `.gdbinit` files automatically from untrusted directories (`set auto-load safe-path`).",
    ],
    limitationsAndWarnings: [
      "Local OS debugger; running unknown binaries under GDB still executes machine code inside your OS.",
    ],
    relatedConcepts: ["Memory Safety", "Debugging", "Stack Overflow", "ASLR"],
    searchKeywords: ["gdb", "debugger", "core dump", "registers", "elf"],
  },
  {
    slug: "autopsy",
    name: "Autopsy",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Graphical digital forensics platform built on The Sleuth Kit for analyzing disk images and filesystem timelines.",
    primaryPurpose:
      "Examine forensic disk images (E01/DD), recover deleted files, parse browser artifacts, and build incident timelines.",
    practicalApplications: [
      "Examining read-only forensic disk copies after host compromise.",
      "Extracting hash lookups, keyword hits, and EXIF timeline evidence.",
    ],
    officialWebsiteUrl: "https://www.autopsy.com/",
    officialDocsUrl: "https://sleuthkit.org/autopsy/docs/",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Windows", "Linux", "macOS"],
    installationGuidance: [
      {
        method: "Official Release",
        commandOrSteps:
          "Install via autopsy.com/download/ alongside Sleuth Kit JNI dependencies on Linux/macOS.",
      },
    ],
    usageExamples: [
      {
        title: "Verify Sleuth Kit disk image partition layout",
        command: "mmls evidence.dd",
        notes: "Inspects disk partitions read-only before mounting Autopsy ingest modules.",
      },
    ],
    configurationNotes: [
      "Always verify SHA-256 chain-of-custody hashes of evidence images before ingestion.",
    ],
    limitationsAndWarnings: [
      "Standalone desktop forensics suite; never analyze live production system disks directly.",
    ],
    relatedConcepts: [
      "Digital Forensics",
      "Chain of Custody",
      "Disk Forensics",
      "Incident Response",
    ],
    searchKeywords: ["autopsy", "sleuth kit", "forensics", "disk image", "timeline"],
  },
  {
    slug: "volatility",
    name: "Volatility 3",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Modular Python framework for extracting forensic artifacts from volatile RAM memory dumps (Windows, Linux, macOS).",
    primaryPurpose:
      "Inspect processes, network sockets, injected DLLs, kernel modules, and command histories from memory snapshots.",
    practicalApplications: [
      "Detecting fileless malware or hollowed processes in RAM acquisitions.",
      "Reconstructing live socket states captured at the time of incident acquisition.",
    ],
    officialWebsiteUrl: "https://www.volatilityfoundation.org/",
    officialDocsUrl: "https://volatility3.readthedocs.io/",
    license: "Volatility Software License (VSL 1.0)",
    supportedOperatingSystems: ["Linux", "Windows", "macOS (Python 3)"],
    installationGuidance: [
      {
        method: "pip / pipx",
        commandOrSteps: "pipx install volatility3",
      },
    ],
    usageExamples: [
      {
        title: "Enumerate Windows process tree from RAM image",
        command: "vol -f memory.raw windows.pstree",
        notes: "Volatility 3 automatically matches symbol tables without manual legacy profiles.",
      },
    ],
    configurationNotes: [
      "Cache offline OS symbol tables (ISF) cleanly for air-gapped incident response stations.",
    ],
    limitationsAndWarnings: [
      "External Python CLI operating on multi-gigabyte memory images; cannot run in browser.",
    ],
    relatedConcepts: ["Memory Forensics", "Incident Response", "Process Injection"],
    searchKeywords: ["volatility", "memory", "ram", "forensics", "dump", "pstree"],
  },
  {
    slug: "binwalk",
    name: "Binwalk",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Fast firmware analysis tool for scanning binary images for embedded file signatures, filesystems (SquashFS), and compressed blobs.",
    primaryPurpose:
      "Inspect and carve embedded filesystems and compressed code inside IoT/router firmware images.",
    practicalApplications: [
      "Discovering hardcoded credentials or outdated packages inside IoT firmware.",
      "Visualizing high-entropy encrypted vs. compressed sections in binaries.",
    ],
    officialWebsiteUrl: "https://github.com/ReFirmLabs/binwalk",
    officialDocsUrl: "https://github.com/ReFirmLabs/binwalk/wiki",
    license: "MIT License (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS"],
    installationGuidance: [
      {
        method: "Package / Cargo (v3 Rust rewrite)",
        commandOrSteps: "sudo apt install binwalk   # or follow ReFirmLabs/binwalk README for v3",
      },
    ],
    usageExamples: [
      {
        title: "Scan firmware entropy without extracting files",
        command: "binwalk -E firmware.bin",
        notes: "Identifies encrypted/compressed regions safely.",
      },
    ],
    configurationNotes: [
      "Never run legacy recursive extraction (`-e -M`) as root on untrusted firmware images due to symlink/traversal bugs.",
    ],
    limitationsAndWarnings: [
      "External firmware tool; CyberNexus's File Signature Analyzer handles header magic bytes only.",
    ],
    relatedConcepts: ["Firmware Security", "Embedded Systems", "Magic Bytes", "IoT Security"],
    searchKeywords: ["binwalk", "firmware", "iot", "squashfs", "entropy", "extraction"],
  },
  {
    slug: "jadx",
    name: "JADX",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Dex-to-Java decompiler providing both CLI and GUI inspection for Android APK, DEX, and AAB packages.",
    primaryPurpose:
      "Inspect Android bytecode, `AndroidManifest.xml` permissions, exported components, and API endpoints statically.",
    practicalApplications: [
      "Auditing Android mobile apps for hardcoded secrets and insecure deep links.",
      "Reviewing exported Activities, BroadcastReceivers, and WebView controls.",
    ],
    officialWebsiteUrl: "https://github.com/skylot/jadx",
    officialDocsUrl: "https://github.com/skylot/jadx/wiki",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Windows", "macOS", "Linux (JDK 11+)"],
    installationGuidance: [
      {
        method: "Homebrew / Release ZIP",
        commandOrSteps:
          "brew install jadx   # or download release zip from github.com/skylot/jadx/releases",
      },
    ],
    usageExamples: [
      {
        title: "Decompile APK statically into output folder",
        command: "jadx -d ./out_src app-release.apk",
        notes: "Static inspection; never executes APK code.",
      },
    ],
    configurationNotes: [
      "Enable deobfuscation carefully when inspecting heavily minified/ProGuard Android bytecode.",
    ],
    limitationsAndWarnings: [
      "External Java application; cannot bypass server-side controls or runtime native JNI protection statically alone.",
    ],
    relatedConcepts: [
      "Mobile Security",
      "Android Security",
      "Reverse Engineering",
      "Static Analysis",
    ],
    searchKeywords: ["jadx", "android", "apk", "dex", "mobile", "decompiler"],
  },
  {
    slug: "frida",
    name: "Frida",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "Dynamic instrumentation toolkit injecting V8/QuickJS hooks into running native, Android, iOS, and desktop processes.",
    primaryPurpose:
      "Observe runtime function arguments, cryptographic calls, and network API usage in authorized mobile/app testing labs.",
    practicalApplications: [
      "Tracing runtime API arguments without modifying source code.",
      "Testing certificate pinning resilience in owned test builds.",
    ],
    officialWebsiteUrl: "https://frida.re/",
    officialDocsUrl: "https://frida.re/docs/home/",
    license: "wxWindows Library Licence (LGPL-compatible)",
    supportedOperatingSystems: [
      "Windows",
      "macOS",
      "Linux (host CLI targeting Android/iOS/Desktop)",
    ],
    installationGuidance: [
      {
        method: "pipx / pip",
        commandOrSteps: "pipx install frida-tools",
      },
    ],
    usageExamples: [
      {
        title: "List running applications over USB device",
        command: "frida-ps -Uai",
        notes: "Enumerates installed/running processes on an authorized test device.",
      },
    ],
    configurationNotes: [
      "Ensure `frida-server` version on the test device strictly matches host `frida-tools` version.",
    ],
    limitationsAndWarnings: [
      "Requires root/jailbreak or instrumented app builds on local test devices; never runs in browser.",
    ],
    relatedConcepts: ["Dynamic Analysis", "Mobile Security", "Certificate Pinning"],
    searchKeywords: ["frida", "instrumentation", "hooking", "android", "ios", "runtime"],
  },
  {
    slug: "mobsf",
    name: "MobSF (Mobile Security Framework)",
    category: "reverse_engineering_forensics",
    executionType: "external_tool",
    shortDescription:
      "All-in-one open-source automated mobile app (Android, iOS, Windows) static and dynamic security assessment platform.",
    primaryPurpose:
      "Perform automated manifest, permission, binary hardening, and code-scanning audits of mobile application packages.",
    practicalApplications: [
      "Running pre-release security checks on APK/IPA builds in CI/CD.",
      "Checking ATS/Network Security Config, debug flags, and third-party SDK risks.",
    ],
    officialWebsiteUrl: "https://mobsf.github.io/",
    officialDocsUrl: "https://mobsf.github.io/docs/",
    license: "GPLv3 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows", "Docker"],
    installationGuidance: [
      {
        method: "Official Docker Container",
        commandOrSteps: "docker pull opensecurity/mobile-security-framework-mobsf:latest",
      },
    ],
    usageExamples: [
      {
        title: "Start local MobSF container cleanly",
        command:
          "docker run -it --rm -p 127.0.0.1:8000:8000 opensecurity/mobile-security-framework-mobsf:latest",
        notes: "Binds port strictly to loopback `127.0.0.1` for local workstation use.",
      },
    ],
    configurationNotes: [
      "Restrict MobSF web interface behind localhost or VPN authentication; uploaded APKs remain stored locally in MobSF data.",
    ],
    limitationsAndWarnings: [
      "External server/Docker container; static heuristics require human confirmation to eliminate false positives.",
    ],
    relatedConcepts: ["Mobile Security", "OWASP MASVS", "Static Analysis"],
    searchKeywords: ["mobsf", "mobile", "apk", "ipa", "masvs", "android", "ios"],
  },

  // Malware Analysis
  {
    slug: "yara",
    name: "YARA",
    category: "malware_analysis",
    executionType: "external_tool",
    shortDescription:
      "Pattern-matching swiss army knife for malware researchers to classify binaries and memory dumps via textual or binary signatures.",
    primaryPurpose:
      "Identify malware families, suspicious strings, and structural indicators across filesystems and memory captures.",
    practicalApplications: [
      "Hunting indicators of compromise (IOCs) during incident response.",
      "Writing reproducible rules for binary triage pipelines.",
    ],
    officialWebsiteUrl: "https://virustotal.github.io/yara/",
    officialDocsUrl: "https://yara.readthedocs.io/",
    license: "BSD-3-Clause (Open Source)",
    supportedOperatingSystems: ["Linux", "Windows", "macOS"],
    installationGuidance: [
      {
        method: "System Package / YARA-X",
        commandOrSteps: "sudo apt install yara   # or: brew install yara",
      },
    ],
    usageExamples: [
      {
        title: "Scan isolated sample directory against vetted ruleset",
        command: "yara -r ./rules/index.yar ./isolated_samples/",
        notes: "Evaluates rules purely statically without running samples.",
      },
    ],
    configurationNotes: [
      "Use `condition: filesize < 20MB` guards in rules to prevent expensive regex/wildcard scanning on large blobs.",
    ],
    limitationsAndWarnings: [
      "External CLI scanner; signature-based detection can miss packed or polymorphic payloads.",
    ],
    relatedConcepts: ["Malware Analysis", "Threat Hunting", "IOCs", "Static Analysis"],
    searchKeywords: ["yara", "malware", "rules", "ioc", "signatures", "threat hunting"],
  },
  {
    slug: "remnux",
    name: "REMnux",
    category: "malware_analysis",
    executionType: "external_tool",
    shortDescription:
      "Curated Ubuntu-based Linux toolkit and Docker collection pre-packaged for reverse-engineering and analyzing malicious software.",
    primaryPurpose:
      "Provide an isolated forensic workstation preloaded with static/dynamic script, document, and binary analysis utilities.",
    practicalApplications: [
      "Deobfuscating suspicious Office macros, PDFs, JavaScript, and ELF/PE samples safely.",
      "Simulating fake DNS/HTTP responses via INetSim inside an air-gapped lab subnet.",
    ],
    officialWebsiteUrl: "https://remnux.org/",
    officialDocsUrl: "https://docs.remnux.org/",
    license: "Curated Linux Distribution (Open Source collection of individual tool licenses)",
    supportedOperatingSystems: ["Linux (OVA Virtual Appliance / Dedicated Ubuntu / Docker)"],
    installationGuidance: [
      {
        method: "Virtual Appliance / Installer",
        commandOrSteps:
          "Download the verified REMnux OVA VM image or install via `remnux install` on Ubuntu per docs.remnux.org.",
      },
    ],
    usageExamples: [
      {
        title: "Inspect suspicious Office document macros inside REMnux",
        command: "olevba suspicious.docm",
        notes: "Run strictly inside an isolated host-only VM without internet bridging.",
      },
    ],
    configurationNotes: [
      "Configure VM networking as Host-Only / Internal before opening active malware samples.",
    ],
    limitationsAndWarnings: ["Full OS/VM lab environment; cannot execute inside CyberNexus."],
    relatedConcepts: ["Malware Analysis", "Sandboxing", "Static Analysis", "Document Forensics"],
    searchKeywords: ["remnux", "malware", "sandbox", "olevba", "vm", "forensics"],
  },

  // Cloud and Container Security
  {
    slug: "prowler",
    name: "Prowler",
    category: "cloud_container",
    executionType: "external_tool",
    shortDescription:
      "Open-source cloud security posture assessment (CSPM) CLI covering AWS, Azure, GCP, and Kubernetes against CIS & compliance benchmarks.",
    primaryPurpose:
      "Audit cloud IAM policies, storage exposure, encryption defaults, and logging posture via read-only cloud API calls.",
    practicalApplications: [
      "Auditing AWS/GCP/Azure accounts against CIS Benchmarks and SOC2/PCI profiles.",
      "Detecting public S3/GCS buckets and overly permissive IAM roles.",
    ],
    officialWebsiteUrl: "https://prowler.com/",
    officialDocsUrl: "https://docs.prowler.com/",
    license: "Apache License 2.0 (Open Source CLI)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows (WSL)", "Docker"],
    installationGuidance: [
      {
        method: "pipx / Docker",
        commandOrSteps: "pipx install prowler",
      },
    ],
    usageExamples: [
      {
        title: "Run read-only CIS compliance check on authorized AWS profile",
        command: "prowler aws --profile read-only-audit --compliance cis_2.0_aws",
        notes: "Uses read-only `SecurityAudit` IAM permissions.",
      },
    ],
    configurationNotes: [
      "Bind Prowler execution strictly to dedicated read-only audit IAM roles rather than admin credentials.",
    ],
    limitationsAndWarnings: [
      "External CLI requiring cloud SDK credentials; outputs can be heavy for large multi-account organizations.",
    ],
    relatedConcepts: ["Cloud Security", "CSPM", "IAM", "CIS Benchmarks"],
    searchKeywords: ["prowler", "aws", "gcp", "azure", "cspm", "cloud", "cis"],
  },
  {
    slug: "scoutsuite",
    name: "ScoutSuite",
    category: "cloud_container",
    executionType: "external_tool",
    shortDescription:
      "Multi-cloud security auditing tool gathering read-only configuration metadata into an offline HTML posture report.",
    primaryPurpose:
      "Collect multi-cloud configuration state across AWS, Azure, and GCP and surface attack-surface risks.",
    practicalApplications: [
      "Exporting single-file offline posture dashboards for cloud architecture reviews.",
      "Reviewing security group ingress rules and unencrypted cloud volumes.",
    ],
    officialWebsiteUrl: "https://github.com/nccgroup/ScoutSuite",
    officialDocsUrl: "https://github.com/nccgroup/ScoutSuite/wiki",
    license: "GPLv2 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows (Python 3)"],
    installationGuidance: [
      {
        method: "pipx",
        commandOrSteps: "pipx install scoutsuite",
      },
    ],
    usageExamples: [
      {
        title: "Audit AWS account via read-only profile",
        command: "scout aws --profile audit-ro --no-browser",
        notes: "Generates local HTML report without modifying cloud resources.",
      },
    ],
    configurationNotes: [
      "Scope `--services` flags in massive cloud accounts to reduce API rate-limit throttling.",
    ],
    limitationsAndWarnings: [
      "External Python tool using read-only cloud credentials locally; verify upstream maintenance/cloud API compatibility.",
    ],
    relatedConcepts: ["Cloud Security", "Infrastructure Security", "IAM"],
    searchKeywords: ["scoutsuite", "cloud", "nccgroup", "aws", "azure", "gcp"],
  },
  {
    slug: "trivy",
    name: "Trivy",
    category: "cloud_container",
    executionType: "external_tool",
    shortDescription:
      "Fast vulnerability, misconfiguration, secret, and SBOM scanner for container images, filesystems, Git repos, and Kubernetes.",
    primaryPurpose:
      "Detect known CVEs in OS/language packages, Docker/IaC misconfigurations, and accidental leaked secrets before deploy.",
    practicalApplications: [
      "Scanning container images in CI pipelines prior to registry push.",
      "Generating CycloneDX/SPDX Software Bills of Materials (SBOM).",
    ],
    officialWebsiteUrl: "https://trivy.dev/",
    officialDocsUrl: "https://aquasecurity.github.io/trivy/",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows", "Docker"],
    installationGuidance: [
      {
        method: "Homebrew / APT",
        commandOrSteps:
          "brew install trivy   # or official Aqua APT repo per aquasecurity.github.io/trivy",
      },
    ],
    usageExamples: [
      {
        title: "Scan local container image for HIGH/CRITICAL CVEs",
        command: "trivy image --severity HIGH,CRITICAL nginx:alpine",
        notes: "Downloads vulnerability DB locally and inspects image layers read-only.",
      },
    ],
    configurationNotes: [
      "Add `.trivyignore` with documented justification & expiration dates for verified false positives.",
    ],
    limitationsAndWarnings: [
      "External Go CLI requiring updated vulnerability databases; CVE presence does not prove runtime exploitability.",
    ],
    relatedConcepts: [
      "Container Security",
      "Vulnerability Management",
      "SBOM",
      "Supply Chain Security",
    ],
    searchKeywords: ["trivy", "cve", "docker", "container", "sbom", "aquasecurity"],
  },
  {
    slug: "checkov",
    name: "Checkov",
    category: "cloud_container",
    executionType: "external_tool",
    shortDescription:
      "Static code analysis tool for Infrastructure-as-Code (Terraform, CloudFormation, Kubernetes, Helm, Dockerfile).",
    primaryPurpose:
      "Catch cloud misconfigurations (public buckets, unencrypted KMS/RDS, privileged containers) before infrastructure is provisioned.",
    practicalApplications: [
      "Running pre-commit and PR checks on Terraform/Kubernetes manifests.",
      "Enforcing custom organizational Rego/Python compliance policies.",
    ],
    officialWebsiteUrl: "https://www.checkov.io/",
    officialDocsUrl: "https://www.checkov.io/1.Welcome/What%20is%20Checkov.html",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows", "Docker"],
    installationGuidance: [
      {
        method: "pipx / Homebrew",
        commandOrSteps: "pipx install checkov   # or: brew install checkov",
      },
    ],
    usageExamples: [
      {
        title: "Scan Terraform directory statically",
        command: "checkov -d ./infra/terraform --quiet",
        notes: "Analyzes HCL files completely offline without touching live cloud accounts.",
      },
    ],
    configurationNotes: [
      "Inline `#checkov:skip=CKV_...` suppressions should require security review justification.",
    ],
    limitationsAndWarnings: [
      "External static analyzer; runtime drift between IaC code and deployed cloud state still requires CSPM checks.",
    ],
    relatedConcepts: [
      "Infrastructure as Code",
      "Cloud Security",
      "DevSecOps",
      "Kubernetes Security",
    ],
    searchKeywords: ["checkov", "terraform", "iac", "kubernetes", "dockerfile", "devsecops"],
  },

  // Active Directory and Identity Security
  {
    slug: "bloodhound",
    name: "BloodHound",
    category: "active_directory_identity",
    executionType: "external_tool",
    shortDescription:
      "Graph-based Active Directory and Azure AD attack-path visualizer revealing unintended privilege escalation chains.",
    primaryPurpose:
      "Map hidden identity relationships, ACL delegations, Group Policy links, and shortest paths to Tier-0 privileges.",
    practicalApplications: [
      "Blue-team Tier-0 exposure reviews and AD ACL cleanup.",
      "Visualizing blast radius of compromised workstations or service accounts.",
    ],
    officialWebsiteUrl: "https://specterops.io/bloodhound-overview/",
    officialDocsUrl: "https://bloodhound.readthedocs.io/",
    license: "Apache License 2.0 (Community Edition)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows (Docker / CE Server)"],
    installationGuidance: [
      {
        method: "BloodHound CE Docker Compose",
        commandOrSteps:
          "Follow official BloodHound Community Edition quickstart at bloodhound.readthedocs.io.",
      },
    ],
    usageExamples: [
      {
        title: "Explore built-in Tier Zero / Domain Admin queries in GUI",
        command: "Shortest Paths to High Value Targets",
        notes: "Operates on ingested SharpHound/AzureHound JSON snapshots from authorized domains.",
      },
    ],
    configurationNotes: [
      "Treat collected AD graph data as highly sensitive security telemetry; purge snapshots securely after remediation.",
    ],
    limitationsAndWarnings: [
      "External graph database/app; enumerating domain metadata without explicit authorization triggers defensive alerts and violates policy.",
    ],
    relatedConcepts: ["Active Directory", "IAM", "Least Privilege", "Privilege Escalation"],
    searchKeywords: ["bloodhound", "active directory", "ad", "iam", "acl", "tier 0"],
  },
  {
    slug: "impacket",
    name: "Impacket",
    category: "active_directory_identity",
    executionType: "external_tool",
    shortDescription:
      "Collection of Python classes and tools implementing low-level Windows SMB, MSRPC, Kerberos, and LDAP network protocols.",
    primaryPurpose:
      "Inspect and test Windows/Active Directory protocol security controls, Kerberos ticketing, and SMB signing in authorized labs.",
    practicalApplications: [
      "Verifying SMB signing enforcement and NTLM relay mitigations in staging AD labs.",
      "Inspecting Kerberos service ticket encryption suites.",
    ],
    officialWebsiteUrl: "https://github.com/fortra/impacket",
    officialDocsUrl: "https://github.com/fortra/impacket#installation",
    license: "Apache-modified (Fortra Impacket license)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows"],
    installationGuidance: [
      {
        method: "pipx",
        commandOrSteps: "pipx install impacket",
      },
    ],
    usageExamples: [
      {
        title: "Verify Kerberos clock skew and TGT retrieval in authorized lab",
        command: "impacket-getTGT lab.invalid/audituser -k",
        notes: "Tests Kerberos authentication flows inside isolated lab domains.",
      },
    ],
    configurationNotes: [
      "Ensure `/etc/krb5.conf` and DNS match the lab KDC realm cleanly when using Kerberos (`-k`).",
    ],
    limitationsAndWarnings: [
      "External Python library; use strictly inside owned test environments or explicitly authorized red/purple engagements.",
    ],
    relatedConcepts: ["Active Directory", "Kerberos", "SMB", "NTLM"],
    searchKeywords: ["impacket", "kerberos", "smb", "ntlm", "active directory", "rpc"],
  },

  // Cryptography
  {
    slug: "openssl",
    name: "OpenSSL",
    category: "cryptography",
    executionType: "external_tool",
    shortDescription:
      "General-purpose open-source TLS/SSL protocol toolkit and cryptographic CLI library.",
    primaryPurpose:
      "Inspect X.509 certificates, generate CSRs/keys, benchmark ciphers, and test TLS handshake negotiation.",
    practicalApplications: [
      "Verifying certificate chains, Subject Alternative Names (SANs), and expiration dates.",
      "Validating TLS 1.3 support and OCSP stapling on staging endpoints.",
    ],
    officialWebsiteUrl: "https://www.openssl.org/",
    officialDocsUrl: "https://docs.openssl.org/",
    license: "Apache License 2.0 (OpenSSL 3.x)",
    supportedOperatingSystems: ["Linux", "macOS", "Windows", "BSD"],
    installationGuidance: [
      {
        method: "System Package",
        commandOrSteps: "sudo apt install openssl   # or: brew install openssl@3",
      },
    ],
    usageExamples: [
      {
        title: "Inspect X.509 certificate details locally",
        command: "openssl x509 -in server.crt -noout -text",
        notes: "Reads certificate extensions, key size, and signature algorithm cleanly.",
      },
      {
        title: "Test authorized endpoint TLS certificate chain",
        command:
          "openssl s_client -connect example.com:443 -servername example.com -tls1_3 </dev/null",
        notes: "Shows negotiated protocol, cipher, and certificate verification result.",
      },
    ],
    configurationNotes: [
      "Upgrade to OpenSSL 3.x LTS releases and disable TLS 1.0/1.1/SSLv3 everywhere.",
    ],
    limitationsAndWarnings: [
      "External native CLI; CyberNexus built-in crypto tools handle SHA digests, HMAC, and AES-GCM without native binaries.",
    ],
    relatedConcepts: ["TLS", "PKI", "X.509 Certificates", "Symmetric Cryptography"],
    searchKeywords: ["openssl", "tls", "ssl", "x509", "certificate", "pki", "csr"],
  },
  {
    slug: "cyberchef",
    name: "CyberChef",
    category: "cryptography",
    executionType: "external_tool",
    shortDescription:
      "GCHQ's 'Cyber Swiss Army Knife' web app for chaining client-side encoding, compression, parsing, and cryptographic operations.",
    primaryPurpose:
      "Build multi-step reversible transformation recipes for decoding obfuscated scripts, logs, ASN.1 certs, and captures.",
    practicalApplications: [
      "Deobfuscating multi-layer Base64/Gzip/XOR PowerShell payloads safely.",
      "Parsing ASN.1 DER structures and extracting indicators cleanly.",
    ],
    officialWebsiteUrl: "https://gchq.github.io/CyberChef/",
    officialDocsUrl: "https://github.com/gchq/CyberChef/wiki",
    license: "Apache License 2.0 (Open Source)",
    supportedOperatingSystems: ["Web Browser (Client-Side) / Offline HTML Standalone / Docker"],
    installationGuidance: [
      {
        method: "Official Standalone Bundle / GitHub Pages",
        commandOrSteps:
          "Access hosted static app at gchq.github.io/CyberChef/ or download the single-file offline ZIP from github.com/gchq/CyberChef/releases.",
      },
    ],
    usageExamples: [
      {
        title: "Decode chained Base64 + Gunzip recipe",
        command: "From Base64 -> Gunzip -> Generic Code Beautify",
        notes: "Replaces brittle ad-hoc scripts for multi-layer malware/log decoding.",
      },
    ],
    configurationNotes: [
      "Download the official offline ZIP release when handling sensitive incident artifacts on air-gapped systems.",
    ],
    limitationsAndWarnings: [
      "Separate standalone application; CyberNexus provides integrated daily utilities internally and links to CyberChef for deep recipe chaining.",
    ],
    relatedConcepts: ["Base64", "Data Encoding", "Malware Analysis", "Cryptography"],
    searchKeywords: ["cyberchef", "gchq", "recipe", "decode", "xor", "asn1"],
  },
];
