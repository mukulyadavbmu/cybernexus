import { AlertTriangle, FileCheck2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { CopyTextButton } from "@/modules/toolkit/components/CopyTextButton";
import {
  analyzeFileSignatureHex,
  buildSyntheticSamplePcap,
  estimatePasswordEntropy,
  hexBytesToText,
  LINUX_COMMAND_CATALOG,
  parsePcapMetadata,
  textToAsciiTable,
  type PcapMetadataResult,
} from "@/modules/toolkit/utilities/systemFileAnalyzers";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";

export function LinuxCommandReferenceTool(): React.JSX.Element {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const norm = search.trim().toLowerCase();
  const filtered = LINUX_COMMAND_CATALOG.filter((item) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (!norm) return true;
    return (
      item.command.toLowerCase().includes(norm) ||
      item.summary.toLowerCase().includes(norm) ||
      item.example.toLowerCase().includes(norm)
    );
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Defensive Linux Command Reference</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="linux-cmd-search" className="text-xs font-medium">
              Filter Commands
            </label>
            <Input
              id="linux-cmd-search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              placeholder="ss, lsof, journalctl, chmod, tcpdump..."
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="linux-cmd-cat" className="text-xs font-medium">
              Category
            </label>
            <select
              id="linux-cmd-cat"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="all">All Categories</option>
              <option value="Permissions & Files">Permissions & Files</option>
              <option value="Processes & Sockets">Processes & Sockets</option>
              <option value="Logs & Text">Logs & Text</option>
              <option value="Network & Crypto">Network & Crypto</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          {filtered.map((entry) => (
            <div key={entry.command} className="rounded-md border border-border p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold">{entry.command}</span>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{entry.category}</Badge>
                  <CopyTextButton value={entry.example} label="Copy Example" />
                </div>
              </div>
              <p className="mt-1 text-muted-foreground">{entry.summary}</p>
              <pre className="mt-2 overflow-x-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
                {entry.example}
              </pre>
              <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                Note: {entry.cautionNote}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function AsciiConverterTool(): React.JSX.Element {
  const [textInput, setTextInput] = useState("MZ");
  const [hexInput, setHexInput] = useState("4D 5A 90 00");

  const rows = textToAsciiTable(textInput);

  let decodedHexText = "";
  let hexError: string | null = null;
  try {
    decodedHexText = hexBytesToText(hexInput);
  } catch (err) {
    hexError = err instanceof Error ? err.message : "Invalid hex input.";
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Text to ASCII / Hex / Binary Byte Inspector</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="ascii-text-input" className="text-xs font-medium">
              UTF-8 / ASCII Text
            </label>
            <Input
              id="ascii-text-input"
              value={textInput}
              onChange={(event) => {
                setTextInput(event.target.value);
              }}
            />
          </div>

          <div className="overflow-x-auto rounded border border-border">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2">Char</th>
                  <th className="px-2.5 py-2">Dec</th>
                  <th className="px-2.5 py-2">Hex</th>
                  <th className="px-2.5 py-2">Octal</th>
                  <th className="px-2.5 py-2">Binary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r, idx) => (
                  <tr key={`${r.hex}-${String(idx)}`}>
                    <td className="px-2.5 py-1.5 font-semibold">{r.char}</td>
                    <td className="px-2.5 py-1.5">{String(r.decimal)}</td>
                    <td className="px-2.5 py-1.5">0x{r.hex}</td>
                    <td className="px-2.5 py-1.5">{r.octal}</td>
                    <td className="px-2.5 py-1.5">{r.binary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Hex Bytes to Text Decoder</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="ascii-hex-input" className="text-xs font-medium">
              Hexadecimal Byte Stream
            </label>
            <Input
              id="ascii-hex-input"
              value={hexInput}
              onChange={(event) => {
                setHexInput(event.target.value);
              }}
              className="font-mono"
            />
          </div>
          {hexError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {hexError}
            </p>
          ) : (
            <div className="flex items-center justify-between rounded border border-border bg-muted/30 p-2.5 text-xs">
              <span className="font-mono">{decodedHexText || "—"}</span>
              <CopyTextButton value={decodedHexText} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function FileSignatureAnalyzerTool(): React.JSX.Element {
  const [hexInput, setHexInput] = useState("4D 5A 90 00");
  const [declaredName, setDeclaredName] = useState("invoice.pdf");
  const [fileError, setFileError] = useState<string | null>(null);

  async function handleFileHeaderRead(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileError(null);
    try {
      const slice = file.slice(0, 64);
      const buf = await slice.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const hexStr = Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
        .join(" ");
      setHexInput(hexStr);
      setDeclaredName(file.name);
    } catch {
      setFileError("Could not read file header bytes locally.");
    }
  }

  let analysis = null;
  let error: string | null = null;
  try {
    analysis = analyzeFileSignatureHex(hexInput, declaredName);
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid hex input.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Magic Bytes & Extension Spoofing Inspector</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="filesig-upload" className="text-xs font-medium">
              Inspect First 64 Bytes of Local File (Never Uploaded)
            </label>
            <Input
              id="filesig-upload"
              type="file"
              onChange={(event) => {
                void handleFileHeaderRead(event);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="filesig-filename" className="text-xs font-medium">
              Declared Filename (for Extension Spoofing Check)
            </label>
            <Input
              id="filesig-filename"
              value={declaredName}
              onChange={(event) => {
                setDeclaredName(event.target.value);
              }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="filesig-hex" className="text-xs font-medium">
            Leading Header Hex Bytes
          </label>
          <Input
            id="filesig-hex"
            value={hexInput}
            onChange={(event) => {
              setHexInput(event.target.value);
            }}
            className="font-mono"
          />
        </div>

        {fileError || error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {fileError ?? error}
          </p>
        ) : analysis ? (
          <div className="space-y-3 text-xs">
            {analysis.extensionMismatchWarning ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{analysis.extensionMismatchWarning}</p>
              </div>
            ) : null}

            {analysis.matches.length === 0 ? (
              <p className="text-muted-foreground">
                No signature matched in the local catalog (may be plain UTF-8 text or an unlisted
                binary container).
              </p>
            ) : (
              <div className="space-y-2">
                {analysis.matches.map((sig) => (
                  <div key={sig.magicHexPrefix} className="rounded border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
                        {sig.formatName}
                      </span>
                      <Badge variant="outline">{sig.mimeHint}</Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">{sig.securityNote}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PasswordEntropyTool(): React.JSX.Element {
  const [candidate, setCandidate] = useState("");
  const res = estimatePasswordEntropy(candidate);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Password Search-Space Entropy Estimator</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="note"
          className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{res.disclaimer}</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="entropy-password-input" className="text-xs font-medium">
            Candidate Passphrase (Ephemeral Browser Memory Only)
          </label>
          <Input
            id="entropy-password-input"
            type="password"
            autoComplete="off"
            value={candidate}
            onChange={(event) => {
              setCandidate(event.target.value);
            }}
            placeholder="Type a demo passphrase to evaluate length and diversity..."
          />
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-4">
          <div className="rounded border border-border p-2.5">
            <p className="text-[11px] text-muted-foreground">Length</p>
            <p className="mt-0.5 font-mono font-semibold">{String(res.length)} chars</p>
          </div>
          <div className="rounded border border-border p-2.5">
            <p className="text-[11px] text-muted-foreground">Character Pool</p>
            <p className="mt-0.5 font-mono font-semibold">{String(res.poolSize)} symbols</p>
          </div>
          <div className="rounded border border-border p-2.5">
            <p className="text-[11px] text-muted-foreground">Estimated Entropy</p>
            <p className="mt-0.5 font-mono font-semibold">{String(res.estimatedBits)} bits</p>
          </div>
          <div className="rounded border border-border p-2.5">
            <p className="text-[11px] text-muted-foreground">Classification</p>
            <p className="mt-0.5 font-semibold">{res.strengthCategory}</p>
          </div>
        </div>

        {res.warnings.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">
            {res.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PcapMetadataAnalyzerTool(): React.JSX.Element {
  const [result, setResult] = useState<PcapMetadataResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 10 * 1024 * 1024) {
      setError("Local browser capture inspection is capped at 10 MiB for UI responsiveness.");
      setResult(null);
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      setResult(parsePcapMetadata(buf));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Failed to parse capture headers.");
    }
  }

  function handleLoadSyntheticSample(): void {
    setError(null);
    const sampleBuf = buildSyntheticSamplePcap();
    setResult(parsePcapMetadata(sampleBuf));
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Static PCAP / PCAPNG Header & Metadata Analyzer</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 space-y-1">
            <label htmlFor="pcap-file-input" className="text-xs font-medium">
              Upload `.pcap` or `.pcapng` File (Max 10 MiB, Inspected Locally)
            </label>
            <Input
              id="pcap-file-input"
              type="file"
              accept=".pcap,.pcapng,.cap"
              onChange={(event) => {
                void handleFileSelect(event);
              }}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleLoadSyntheticSample}>
            Load Safe Sample PCAP
          </Button>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : result ? (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Format", `${result.format} (${result.version})`],
                ["Link Layer", result.linkTypeLabel],
                ["Packets Parsed", String(result.packetCount)],
                ["Capture Duration", `${String(result.durationSeconds)} s`],
                ["Total Captured Bytes", `${String(result.totalCapturedBytes)} B`],
                [
                  "Min / Max Packet",
                  `${String(result.minPacketBytes)} / ${String(result.maxPacketBytes)} B`,
                ],
              ].map(([label, val]) => (
                <div key={label} className="rounded border border-border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-0.5 font-mono font-semibold">{val}</p>
                </div>
              ))}
            </div>

            {result.samplePackets.length > 0 ? (
              <div className="overflow-x-auto rounded border border-border">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2">#</th>
                      <th className="px-2.5 py-2">Timestamp (UTC)</th>
                      <th className="px-2.5 py-2">Len</th>
                      <th className="px-2.5 py-2">Header Flow Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.samplePackets.map((pkt) => (
                      <tr key={pkt.index}>
                        <td className="px-2.5 py-1.5">{String(pkt.index)}</td>
                        <td className="px-2.5 py-1.5">{pkt.timestampIso}</td>
                        <td className="px-2.5 py-1.5">{String(pkt.capturedLength)} B</td>
                        <td className="px-2.5 py-1.5">{pkt.protocolSummary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Select a local capture file or click &ldquo;Load Safe Sample PCAP&rdquo; to inspect
            packet header metadata offline.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
