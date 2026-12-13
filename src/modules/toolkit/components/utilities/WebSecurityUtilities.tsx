import { AlertTriangle, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { CopyTextButton } from "@/modules/toolkit/components/CopyTextButton";
import {
  analyzeHttpSecurityHeaders,
  buildSafeHttpRequestPreview,
  decodeHtmlEntities,
  decodeJwtWithoutVerification,
  encodeDecodeUrl,
  encodeHtmlEntities,
  evaluateSafeRegex,
  formatAndInspectJson,
} from "@/modules/toolkit/utilities/webSecurityAnalyzers";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";

export function HttpHeaderAnalyzerTool(): React.JSX.Element {
  const [rawHeaders, setRawHeaders] = useState(
    [
      "HTTP/2 200",
      "Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "X-Content-Type-Options: nosniff",
      "X-Powered-By: Express",
      "Set-Cookie: session_id=abc123; Path=/; HttpOnly",
    ].join("\n")
  );

  const findings = analyzeHttpSecurityHeaders(rawHeaders);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">HTTP Response Security Header Analyzer</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="http-headers-input" className="text-xs font-medium">
            Paste Raw HTTP Response Headers
          </label>
          <textarea
            id="http-headers-input"
            rows={5}
            value={rawHeaders}
            onChange={(event) => {
              setRawHeaders(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          {findings.map((item, idx) => (
            <div
              key={`${item.header}-${String(idx)}`}
              className="rounded-md border border-border p-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold">{item.header}</span>
                <Badge
                  variant={
                    item.status === "present_strong"
                      ? "outline"
                      : item.status === "missing" || item.status === "leak_warning"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {item.status.replace("_", " ")}
                </Badge>
              </div>
              {item.value ? (
                <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                  {item.value}
                </p>
              ) : null}
              <p className="mt-1 text-foreground">{item.finding}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const DEMO_JWT_TOKEN =
  "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJ1c2VyLWRlbW8iLCJyb2xlIjoibGVhcm5lciIsImlhdCI6MTcwMDAwMDAwMH0.";

export function JwtDecoderTool(): React.JSX.Element {
  const [tokenInput, setTokenInput] = useState(DEMO_JWT_TOKEN);

  let decoded = null;
  let error: string | null = null;
  try {
    decoded = decodeJwtWithoutVerification(tokenInput);
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to decode JWT.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">JWT Base64URL Inspector</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>Signature NOT Verified:</strong> Decoding only expands Base64URL JSON headers
            and claims. It never confirms cryptographic authenticity or server trust.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="jwt-raw-input" className="text-xs font-medium">
            Compact JWT String (`header.payload.signature`)
          </label>
          <textarea
            id="jwt-raw-input"
            rows={4}
            autoComplete="off"
            value={tokenInput}
            onChange={(event) => {
              setTokenInput(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : decoded ? (
          <div className="space-y-4 text-xs">
            <div className="space-y-1">
              {decoded.warnings.map((w) => (
                <p key={w} className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {w}
                </p>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Decoded Header (Unverified)</span>
                  <CopyTextButton value={JSON.stringify(decoded.header, null, 2)} />
                </div>
                <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
                  {JSON.stringify(decoded.header, null, 2)}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Decoded Payload Claims (Unverified)</span>
                  <CopyTextButton value={JSON.stringify(decoded.payload, null, 2)} />
                </div>
                <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
                  {JSON.stringify(decoded.payload, null, 2)}
                </pre>
              </div>
            </div>

            {decoded.formattedTimestamps.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {decoded.formattedTimestamps.map((ts) => (
                  <Badge
                    key={ts.claim}
                    variant={ts.expired ? "destructive" : "outline"}
                    className="font-mono"
                  >
                    {ts.claim}: {ts.iso}
                    {ts.expired === true ? " (EXPIRED)" : ""}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function UrlEncoderTool(): React.JSX.Element {
  const [mode, setMode] = useState<
    "encode_component" | "decode_component" | "encode_uri" | "decode_uri"
  >("encode_component");
  const [input, setInput] = useState("https://example.org/callback?next=/admin&scope=read write");

  let output = "";
  let error: string | null = null;
  try {
    output = encodeDecodeUrl(input, mode);
  } catch (err) {
    error = err instanceof Error ? err.message : "URL codec failure.";
  }

  let parsedParams: [string, string][] = [];
  try {
    const parsedUrl = new URL(input);
    parsedParams = Array.from(parsedUrl.searchParams.entries());
  } catch {
    parsedParams = [];
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">URL Percent Encoder / Decoder</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            ["encode_component", "encodeURIComponent"],
            ["decode_component", "decodeURIComponent"],
            ["encode_uri", "encodeURI"],
            ["decode_uri", "decodeURI"],
          ].map(([m, label]) => (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={mode === m ? "default" : "outline"}
              onClick={() => {
                setMode(m as "encode_component" | "decode_component" | "encode_uri" | "decode_uri");
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="url-codec-input" className="text-xs font-medium">
            URL or Query Parameter String
          </label>
          <textarea
            id="url-codec-input"
            rows={3}
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium">Transformed Output</span>
              <CopyTextButton value={output} />
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-muted/30 p-3 font-mono">
              {output}
            </pre>

            {parsedParams.length > 0 ? (
              <div className="space-y-1.5">
                <p className="font-semibold">Detected URL Query Parameters</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {parsedParams.map(([k, v], i) => (
                    <div
                      key={`${k}-${String(i)}`}
                      className="rounded border border-border px-2.5 py-1.5 font-mono"
                    >
                      <span className="font-semibold">{k}</span> = <span>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HtmlEncoderTool(): React.JSX.Element {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [hexEntities, setHexEntities] = useState(false);
  const [input, setInput] = useState('<script>alert("CyberNexus")</script>');

  const output =
    mode === "encode" ? encodeHtmlEntities(input, hexEntities) : decodeHtmlEntities(input);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">HTML Entity Encoder / Decoder (Safe Text Mode)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "encode" ? "default" : "outline"}
            onClick={() => {
              setMode("encode");
            }}
          >
            Encode HTML Entities
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "decode" ? "default" : "outline"}
            onClick={() => {
              setMode("decode");
            }}
          >
            Decode HTML Entities
          </Button>
          {mode === "encode" ? (
            <label className="ml-2 flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={hexEntities}
                onChange={(event) => {
                  setHexEntities(event.target.checked);
                }}
                className="h-4 w-4 rounded border-input"
              />
              Use Hexadecimal Entities (`&#x3c;`)
            </label>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="html-codec-input" className="text-xs font-medium">
            {mode === "encode" ? "Raw Markup / Text" : "HTML Entity Encoded String"}
          </label>
          <textarea
            id="html-codec-input"
            rows={3}
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium">Encoded / Decoded Text Output (Never Executed)</span>
            <CopyTextButton value={output} />
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-muted/30 p-3 font-mono">
            {output || "—"}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

export function HttpRequestBuilderTool(): React.JSX.Element {
  const [method, setMethod] = useState<"GET" | "POST" | "PUT" | "PATCH" | "DELETE">("POST");
  const [url, setUrl] = useState("https://api.example.org/v1/sessions");
  const [headersText, setHeadersText] = useState(
    "Accept: application/json\nContent-Type: application/json"
  );
  const [bodyText, setBodyText] = useState('{\n  "action": "inspect"\n}');

  let preview = null;
  let error: string | null = null;
  try {
    preview = buildSafeHttpRequestPreview(method, url, headersText, bodyText);
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid request inputs.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">HTTP Request Composer & Security Linter</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="space-y-1 sm:col-span-3">
            <label htmlFor="http-method-select" className="text-xs font-medium">
              Method
            </label>
            <select
              id="http-method-select"
              value={method}
              onChange={(event) => {
                setMethod(event.target.value as "GET" | "POST" | "PUT" | "PATCH" | "DELETE");
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-9">
            <label htmlFor="http-builder-url" className="text-xs font-medium">
              Destination URL (SSRF Checked)
            </label>
            <Input
              id="http-builder-url"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
              }}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="http-builder-headers" className="text-xs font-medium">
              Headers (`Key: Value`, one per line)
            </label>
            <textarea
              id="http-builder-headers"
              rows={4}
              value={headersText}
              onChange={(event) => {
                setHeadersText(event.target.value);
              }}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="http-builder-body" className="text-xs font-medium">
              Request Body
            </label>
            <textarea
              id="http-builder-body"
              rows={4}
              value={bodyText}
              onChange={(event) => {
                setBodyText(event.target.value);
              }}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : preview ? (
          <div className="space-y-3 text-xs">
            {preview.securityWarnings.map((w) => (
              <p key={w} className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {w}
              </p>
            ))}

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">HTTP/1.1 Wire Preview</span>
                <CopyTextButton value={preview.rawHttp} label="Copy Raw HTTP" />
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
                {preview.rawHttp}
              </pre>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Quoted `curl` Command</span>
                <CopyTextButton value={preview.curlCommand} label="Copy cURL" />
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
                {preview.curlCommand}
              </pre>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">JavaScript `fetch()` Snippet</span>
                <CopyTextButton value={preview.fetchSnippet} label="Copy fetch()" />
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
                {preview.fetchSnippet}
              </pre>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function JsonFormatterTool(): React.JSX.Element {
  const [indent, setIndent] = useState<2 | 4>(2);
  const [minifiedMode, setMinifiedMode] = useState(false);
  const [input, setInput] = useState('{"service":"cybernexus","controls":["tls1.3","rls"]}');

  let result = null;
  let error: string | null = null;
  try {
    result = formatAndInspectJson(input, indent);
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid JSON.";
  }

  const displayed = result ? (minifiedMode ? result.minified : result.formatted) : "";

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          JSON Formatter, Validator & Prototype-Key Inspector
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={!minifiedMode ? "default" : "outline"}
            onClick={() => {
              setMinifiedMode(false);
            }}
          >
            Pretty Format
          </Button>
          <Button
            type="button"
            size="sm"
            variant={minifiedMode ? "default" : "outline"}
            onClick={() => {
              setMinifiedMode(true);
            }}
          >
            Minify
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setIndent(indent === 2 ? 4 : 2);
            }}
          >
            Indent: {String(indent)} spaces
          </Button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="json-fmt-input" className="text-xs font-medium">
            JSON Payload
          </label>
          <textarea
            id="json-fmt-input"
            rows={5}
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : result ? (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Bytes: {String(result.byteLength)}</Badge>
                <Badge variant="outline">Max Depth: {String(result.maxDepth)}</Badge>
                {result.dangerousKeys.length > 0 ? (
                  <Badge variant="destructive">
                    Prototype risk keys: {result.dangerousKeys.join(", ")}
                  </Badge>
                ) : null}
              </div>
              <CopyTextButton value={displayed} />
            </div>
            <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono">
              {displayed}
            </pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function RegexTesterTool(): React.JSX.Element {
  const [pattern, setPattern] = useState(String.raw`\b(?:\d{1,3}\.){3}\d{1,3}\b`);
  const [flags, setFlags] = useState("g");
  const [sampleText, setSampleText] = useState(
    "Failed SSH login from 203.0.113.45 targeting gateway 192.0.2.10"
  );

  let evalRes = null;
  let error: string | null = null;
  try {
    evalRes = evaluateSafeRegex(pattern, flags, sampleText);
  } catch (err) {
    error = err instanceof Error ? err.message : "Regex error.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Regular Expression Tester & ReDoS Guard</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-3">
            <label htmlFor="regex-pattern-input" className="text-xs font-medium">
              Pattern
            </label>
            <Input
              id="regex-pattern-input"
              value={pattern}
              onChange={(event) => {
                setPattern(event.target.value);
              }}
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="regex-flags-input" className="text-xs font-medium">
              Flags (`gimsu`)
            </label>
            <Input
              id="regex-flags-input"
              value={flags}
              onChange={(event) => {
                setFlags(event.target.value);
              }}
              className="font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            ["IPv4", String.raw`\b(?:\d{1,3}\.){3}\d{1,3}\b`],
            ["SHA-256", String.raw`\b[a-f0-9]{64}\b`],
            ["ReDoS Demo", String.raw`(a+)+$`],
          ].map(([label, pat]) => (
            <Button
              key={label}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (pat) setPattern(pat);
              }}
            >
              Preset: {label}
            </Button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="regex-sample-input" className="text-xs font-medium">
            Sample Text (Max 20,000 Chars)
          </label>
          <textarea
            id="regex-sample-input"
            rows={4}
            value={sampleText}
            onChange={(event) => {
              setSampleText(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : evalRes ? (
          <div className="space-y-3 text-xs">
            {evalRes.redosWarning ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded border border-destructive/40 bg-destructive/10 p-2.5 text-destructive"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{evalRes.redosWarning}</span>
              </div>
            ) : null}
            <p className="font-semibold">Matches Found: {String(evalRes.matches.length)}</p>
            {evalRes.matches.length > 0 ? (
              <div className="space-y-1.5">
                {evalRes.matches.map((m, idx) => (
                  <div
                    key={`${String(m.index)}-${String(idx)}`}
                    className="rounded border border-border bg-muted/20 p-2 font-mono"
                  >
                    <span>
                      @{String(m.index)}..{String(m.end)}:{" "}
                    </span>
                    <mark className="rounded bg-primary/20 px-1 text-foreground">{m.match}</mark>
                    {m.groups.length > 0 ? (
                      <span className="ml-2 text-muted-foreground">
                        Groups: [{m.groups.join(", ")}]
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
