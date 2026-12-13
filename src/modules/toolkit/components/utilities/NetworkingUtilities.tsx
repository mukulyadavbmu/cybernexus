import { useState } from "react";
import { NetworkRequirementNotice } from "@/modules/offline/components/OfflineStatusBanner";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import { CopyTextButton } from "@/modules/toolkit/components/CopyTextButton";
import { dnsRecordTypes, type DnsRecordType } from "@/modules/toolkit/schemas/toolkit.schemas";
import {
  calculateIpv4Subnet,
  COMMON_PORTS_CATALOG,
  convertIpAddress,
  parseDnsZoneLinesLocal,
  queryPublicDnsOverHttps,
  type DohQueryResult,
} from "@/modules/toolkit/utilities/networkCalculators";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";

export function SubnetCalculatorTool(): React.JSX.Element {
  const [cidrInput, setCidrInput] = useState("10.20.40.15/24");

  let result = null;
  let error: string | null = null;
  try {
    result = calculateIpv4Subnet(cidrInput);
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid CIDR input.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">IPv4 CIDR Subnet Workspace</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="cidr-input" className="text-xs font-medium">
              IPv4 CIDR Block
            </label>
            <Input
              id="cidr-input"
              value={cidrInput}
              onChange={(event) => {
                setCidrInput(event.target.value);
              }}
              placeholder="192.168.1.42/24"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["10.20.40.15/24", "172.16.5.2/31", "192.168.0.0/16"].map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setCidrInput(preset);
                }}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : result ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline">{result.addressScope}</Badge>
              <CopyTextButton
                label="Copy Summary"
                value={`CIDR: ${result.cidr}\nMask: ${result.subnetMask}\nNetwork: ${result.networkAddress}\nBroadcast: ${result.broadcastAddress}\nUsable Range: ${result.firstUsableHost} - ${result.lastUsableHost} (${String(result.usableHosts)} hosts)`}
              />
            </div>
            <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Canonical Network", result.networkAddress],
                ["Broadcast Address", result.broadcastAddress],
                ["Subnet Mask", result.subnetMask],
                ["Wildcard Mask", result.wildcardMask],
                ["First Usable Host", result.firstUsableHost],
                ["Last Usable Host", result.lastUsableHost],
                ["Total IP Addresses", String(result.totalAddresses)],
                ["Usable Host Count", String(result.usableHosts)],
              ].map(([label, val]) => (
                <div key={label} className="rounded-md border border-border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-0.5 font-mono font-semibold">{val}</p>
                </div>
              ))}
            </div>
            <div className="rounded-md border border-border p-2.5 text-xs">
              <p className="text-[11px] text-muted-foreground">Binary Netmask</p>
              <p className="mt-0.5 font-mono">{result.binaryNetmask}</p>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function IpConverterTool(): React.JSX.Element {
  const [ipInput, setIpInput] = useState("169.254.169.254");

  let result = null;
  let error: string | null = null;
  try {
    result = convertIpAddress(ipInput);
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid IP value.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">IPv4 / IPv6 Representation Converter</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="ip-convert-input" className="text-xs font-medium">
              IPv4 Dotted, 32-Bit Int/Hex, or IPv6 Address
            </label>
            <Input
              id="ip-convert-input"
              value={ipInput}
              onChange={(event) => {
                setIpInput(event.target.value);
              }}
              placeholder="169.254.169.254 or 2852039166 or 2001:db8::1"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["169.254.169.254", "0x7f000001", "2001:db8::1"].map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setIpInput(preset);
                }}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : result ? (
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="text-[11px] text-muted-foreground">Detected Family & Scope</p>
              <p className="mt-1 font-semibold">
                {result.family} — {result.scopeNote}
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="text-[11px] text-muted-foreground">Integer / Hex Encoding</p>
              <p className="mt-1 break-all font-mono">{result.integerOrHex}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="text-[11px] text-muted-foreground">
                {result.family === "IPv4" ? "Dotted Decimal" : "Full Expanded IPv6"}
              </p>
              <p className="mt-1 break-all font-mono">{result.expandedOrDotted}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="text-[11px] text-muted-foreground">
                {result.family === "IPv4" ? "IPv4-Mapped IPv6" : "Canonical Compressed IPv6"}
              </p>
              <p className="mt-1 break-all font-mono">{result.compressedOrMapped}</p>
            </div>
            <div className="rounded-md border border-border p-3 sm:col-span-2">
              <p className="text-[11px] text-muted-foreground">Binary Representation</p>
              <p className="mt-1 break-all font-mono">{result.binaryRepresentation}</p>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PortReferenceTool(): React.JSX.Element {
  const [filterText, setFilterText] = useState("");
  const [encFilter, setEncFilter] = useState<
    "all" | "Cleartext" | "Encrypted" | "Mixed / Negotiated"
  >("all");

  const normalized = filterText.trim().toLowerCase();
  const filtered = COMMON_PORTS_CATALOG.filter((entry) => {
    if (encFilter !== "all" && entry.encryption !== encFilter) return false;
    if (!normalized) return true;
    return (
      String(entry.port).includes(normalized) ||
      entry.service.toLowerCase().includes(normalized) ||
      entry.summary.toLowerCase().includes(normalized) ||
      entry.securityConsideration.toLowerCase().includes(normalized)
    );
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">TCP/UDP Port Reference Directory</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="port-search-input" className="text-xs font-medium">
              Search Port Number or Service
            </label>
            <Input
              id="port-search-input"
              value={filterText}
              onChange={(event) => {
                setFilterText(event.target.value);
              }}
              placeholder="e.g., 445, SSH, SMB, 5432, Kerberos"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="port-enc-filter" className="text-xs font-medium">
              Transport Posture Filter
            </label>
            <select
              id="port-enc-filter"
              value={encFilter}
              onChange={(event) => {
                setEncFilter(
                  event.target.value as "all" | "Cleartext" | "Encrypted" | "Mixed / Negotiated"
                );
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="all">All Postures</option>
              <option value="Cleartext">Cleartext Only</option>
              <option value="Encrypted">Encrypted</option>
              <option value="Mixed / Negotiated">Mixed / Negotiated</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-2.5 py-2 font-medium">Port</th>
                <th className="px-2.5 py-2 font-medium">Proto</th>
                <th className="px-2.5 py-2 font-medium">Service</th>
                <th className="px-2.5 py-2 font-medium">Posture</th>
                <th className="px-2.5 py-2 font-medium">Security Hardening Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((entry) => (
                <tr key={entry.port}>
                  <td className="px-2.5 py-2 font-mono font-semibold">{String(entry.port)}</td>
                  <td className="px-2.5 py-2">{entry.protocol}</td>
                  <td className="px-2.5 py-2 font-medium">{entry.service}</td>
                  <td className="px-2.5 py-2">
                    <Badge variant={entry.encryption === "Cleartext" ? "destructive" : "outline"}>
                      {entry.encryption}
                    </Badge>
                  </td>
                  <td className="px-2.5 py-2 text-muted-foreground">
                    {entry.securityConsideration}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export function DnsLookupTool(): React.JSX.Element {
  const { isOnline } = useOffline();
  const [zoneText, setZoneText] = useState(
    'example.com. 300 IN A 93.184.216.34\nexample.com. 300 IN MX 10 mail.example.com.\n_dmarc.example.com. 300 IN TXT "v=DMARC1; p=reject; rua=mailto:dmarc@example.com"'
  );
  const [domainInput, setDomainInput] = useState("ietf.org");
  const [recordType, setRecordType] = useState<DnsRecordType>("A");
  const [dohLoading, setDohLoading] = useState(false);
  const [dohError, setDohError] = useState<string | null>(null);
  const [dohResult, setDohResult] = useState<DohQueryResult | null>(null);

  const parsedLocal = parseDnsZoneLinesLocal(zoneText);

  async function handleRunDoh(): Promise<void> {
    setDohError(null);
    setDohResult(null);
    setDohLoading(true);
    try {
      const res = await queryPublicDnsOverHttps(domainInput, recordType);
      setDohResult(res);
    } catch (err) {
      setDohError(err instanceof Error ? err.message : "DNS-over-HTTPS query failed.");
    } finally {
      setDohLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Offline DNS Record / Zone Analyzer</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="dns-zone-input" className="text-xs font-medium">
              Paste `dig`, Zone File, or DNS Answer Lines (Parsed Locally)
            </label>
            <textarea
              id="dns-zone-input"
              rows={4}
              value={zoneText}
              onChange={(event) => {
                setZoneText(event.target.value);
              }}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          {parsedLocal.length > 0 ? (
            <div className="space-y-2">
              {parsedLocal.map((rec, idx) => (
                <div
                  key={`${rec.name}-${rec.type}-${String(idx)}`}
                  className="rounded border border-border p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <Badge variant="secondary">{rec.type}</Badge>
                    <span className="font-semibold">{rec.name}</span>
                    <span className="text-muted-foreground">TTL {rec.ttl}</span>
                    <span className="break-all text-primary">{rec.value}</span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{rec.securityNote}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Paste standard `NAME TTL IN TYPE VALUE` lines to inspect record roles locally.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Explicit Public DNS-over-HTTPS (DoH) Lookup</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <NetworkRequirementNotice
            featureName="Public DNS-over-HTTPS (DoH) Lookup"
            description="Requires active internet access to contact cloudflare-dns.com. The local DNS record/zone analyzer above continues working offline."
          />
          <p className="text-xs text-muted-foreground">
            Requires active internet access and explicit click. Only valid public FQDNs are queried
            against Cloudflare DoH (`cloudflare-dns.com`); localhost, `.local`, `.internal`, and IP
            literals are rejected.
          </p>
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-6">
              <label htmlFor="doh-domain-input" className="text-xs font-medium">
                Public Domain (FQDN)
              </label>
              <Input
                id="doh-domain-input"
                value={domainInput}
                onChange={(event) => {
                  setDomainInput(event.target.value);
                }}
                placeholder="ietf.org"
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <label htmlFor="doh-rtype-select" className="text-xs font-medium">
                Record Type
              </label>
              <select
                id="doh-rtype-select"
                value={recordType}
                onChange={(event) => {
                  setRecordType(event.target.value as DnsRecordType);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {dnsRecordTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end sm:col-span-3">
              <Button
                type="button"
                className="w-full"
                disabled={!isOnline || dohLoading}
                onClick={() => {
                  void handleRunDoh();
                }}
              >
                {dohLoading ? "Querying..." : "Run Public DoH Query"}
              </Button>
            </div>
          </div>

          {dohError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {dohError}
            </p>
          ) : null}

          {dohResult ? (
            <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">
                  {dohResult.domain} ({dohResult.recordType})
                </span>
                <Badge variant="outline">RCODE {String(dohResult.status)}</Badge>
                <Badge variant={dohResult.adFlag ? "default" : "secondary"}>
                  {dohResult.adFlag ? "DNSSEC Authenticated (AD)" : "DNSSEC AD not set"}
                </Badge>
              </div>
              {dohResult.answers.length === 0 ? (
                <p className="text-muted-foreground">No answer records returned.</p>
              ) : (
                <ul className="space-y-1 font-mono">
                  {dohResult.answers.map((ans, idx) => (
                    <li key={`${ans.name}-${String(idx)}`} className="break-all">
                      TTL {String(ans.TTL)}s · {ans.data}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
