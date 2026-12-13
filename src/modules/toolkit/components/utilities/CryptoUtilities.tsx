import { useEffect, useState } from "react";
import { CopyTextButton } from "@/modules/toolkit/components/CopyTextButton";
import {
  hashAlgorithmSchema,
  hmacAlgorithmSchema,
  type SupportedHashAlgorithm,
  type SupportedHmacAlgorithm,
} from "@/modules/toolkit/schemas/toolkit.schemas";
import {
  caesarTransform,
  decodeUtf8Base64,
  decryptAesGcmWithPassphrase,
  encodeUtf8Base64,
  encryptAesGcmWithPassphrase,
  generateBrowserDigest,
  generateBrowserHmac,
  identifyHashFormat,
  type DigestResult,
  type HmacResult,
} from "@/modules/toolkit/utilities/cryptoEngine";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";

export function HashGeneratorTool(): React.JSX.Element {
  const [plaintext, setPlaintext] = useState("CyberNexus");
  const [algorithm, setAlgorithm] = useState<SupportedHashAlgorithm>("SHA-256");
  const [digest, setDigest] = useState<DigestResult | null>(null);
  const [hashCandidate, setHashCandidate] = useState(
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void generateBrowserDigest(plaintext, algorithm)
      .then((res) => {
        if (!cancelled) {
          setDigest(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to compute digest.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [plaintext, algorithm]);

  const candidates = identifyHashFormat(hashCandidate);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Cryptographic Hash Generator (Web Crypto)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-3">
              <label htmlFor="hash-input-text" className="text-xs font-medium">
                Input Data (Stays in Browser)
              </label>
              <Input
                id="hash-input-text"
                value={plaintext}
                onChange={(event) => {
                  setPlaintext(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="hash-algo-select" className="text-xs font-medium">
                Digest Algorithm
              </label>
              <select
                id="hash-algo-select"
                value={algorithm}
                onChange={(event) => {
                  const parsed = hashAlgorithmSchema.safeParse(event.target.value);
                  if (parsed.success) setAlgorithm(parsed.data);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="SHA-256">SHA-256 (Recommended)</option>
                <option value="SHA-384">SHA-384</option>
                <option value="SHA-512">SHA-512</option>
                <option value="SHA-1">SHA-1 (Legacy / Deprecated)</option>
              </select>
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : digest ? (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/20 p-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Hexadecimal ({String(digest.bitLength)}-bit)
                  </p>
                  <p className="mt-0.5 break-all font-mono">{digest.hex}</p>
                </div>
                <CopyTextButton value={digest.hex} label="Copy Hex" />
              </div>
              <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/20 p-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">Base64 Digest</p>
                  <p className="mt-0.5 break-all font-mono">{digest.base64}</p>
                </div>
                <CopyTextButton value={digest.base64} label="Copy Base64" />
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Hash Format Identifier</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="hash-identify-input" className="text-xs font-medium">
              Paste Hex Digest or Modular Password Hash (`$2b$`, `$argon2id$`)
            </label>
            <Input
              id="hash-identify-input"
              value={hashCandidate}
              onChange={(event) => {
                setHashCandidate(event.target.value);
              }}
              placeholder="Paste hash string..."
            />
          </div>

          {candidates.length === 0 ? (
            <p className="text-xs text-muted-foreground">No known hash signature matched.</p>
          ) : (
            <div className="space-y-2">
              {candidates.map((c) => (
                <div key={c.format} className="rounded border border-border p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{c.format}</span>
                    <Badge variant={c.confidence === "Legacy / Weak" ? "destructive" : "secondary"}>
                      {c.confidence}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{c.notes}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function Base64CodecTool(): React.JSX.Element {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [urlSafe, setUrlSafe] = useState(false);
  const [input, setInput] = useState("Zero Trust & PKI Architecture");

  let output = "";
  let hexBytes = "";
  let error: string | null = null;
  try {
    if (mode === "encode") {
      output = encodeUtf8Base64(input, urlSafe);
    } else if (input.trim().length > 0) {
      const decoded = decodeUtf8Base64(input, urlSafe);
      output = decoded.text;
      hexBytes = decoded.hex;
    }
  } catch (err) {
    error = err instanceof Error ? err.message : "Base64 conversion error.";
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">UTF-8 Base64 & Base64URL Codec</CardTitle>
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
            Encode to Base64
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "decode" ? "default" : "outline"}
            onClick={() => {
              setMode("decode");
            }}
          >
            Decode to UTF-8
          </Button>
          <label className="ml-2 flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={urlSafe}
              onChange={(event) => {
                setUrlSafe(event.target.checked);
              }}
              className="h-4 w-4 rounded border-input"
            />
            URL-safe (`base64url`)
          </label>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="base64-input" className="text-xs font-medium">
            {mode === "encode" ? "Plaintext UTF-8 Input" : "Base64 / Base64URL Input"}
          </label>
          <textarea
            id="base64-input"
            rows={4}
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
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Result</span>
              <CopyTextButton value={output} />
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-muted/30 p-3 font-mono text-xs">
              {output || "—"}
            </pre>
            {hexBytes ? (
              <p className="break-all font-mono text-[11px] text-muted-foreground">
                Hex bytes: {hexBytes}
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HmacGeneratorTool(): React.JSX.Element {
  const [message, setMessage] = useState('{"event":"invoice.paid","amount":199}');
  const [secretKey, setSecretKey] = useState("demo-webhook-secret-key");
  const [algorithm, setAlgorithm] = useState<SupportedHmacAlgorithm>("SHA-256");
  const [expectedHex, setExpectedHex] = useState("");
  const [result, setResult] = useState<HmacResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void generateBrowserHmac(message, secretKey, algorithm, expectedHex)
      .then((res) => {
        if (!cancelled) {
          setResult(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult(null);
          setError(err instanceof Error ? err.message : "HMAC computation failed.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [message, secretKey, algorithm, expectedHex]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">HMAC Generator & Tag Verifier</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="hmac-secret-input" className="text-xs font-medium">
              Shared Secret Key (Browser Memory Only)
            </label>
            <Input
              id="hmac-secret-input"
              type="password"
              autoComplete="off"
              value={secretKey}
              onChange={(event) => {
                setSecretKey(event.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="hmac-algo-select" className="text-xs font-medium">
              Hash Function
            </label>
            <select
              id="hmac-algo-select"
              value={algorithm}
              onChange={(event) => {
                const parsed = hmacAlgorithmSchema.safeParse(event.target.value);
                if (parsed.success) setAlgorithm(parsed.data);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="SHA-256">HMAC-SHA256</option>
              <option value="SHA-384">HMAC-SHA384</option>
              <option value="SHA-512">HMAC-SHA512</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="hmac-message-input" className="text-xs font-medium">
            Message Payload
          </label>
          <textarea
            id="hmac-message-input"
            rows={3}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
            }}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="hmac-verify-input" className="text-xs font-medium">
            Expected Hex Tag (Optional Constant-Time Comparison)
          </label>
          <Input
            id="hmac-verify-input"
            value={expectedHex}
            onChange={(event) => {
              setExpectedHex(event.target.value);
            }}
            placeholder="Paste expected hex MAC to verify..."
          />
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : result ? (
          <div className="space-y-2 text-xs">
            {result.matchesExpected !== null ? (
              <Badge variant={result.matchesExpected ? "default" : "destructive"}>
                {result.matchesExpected ? "Tag Verified: Matches" : "Tag Mismatch"}
              </Badge>
            ) : null}
            <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/20 p-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Hex MAC</p>
                <p className="mt-0.5 break-all font-mono">{result.hex}</p>
              </div>
              <CopyTextButton value={result.hex} label="Copy Hex" />
            </div>
            <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/20 p-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Base64 MAC</p>
                <p className="mt-0.5 break-all font-mono">{result.base64}</p>
              </div>
              <CopyTextButton value={result.base64} label="Copy Base64" />
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function EncryptionPlaygroundTool(): React.JSX.Element {
  const [plaintext, setPlaintext] = useState("Confidential lab exercise note");
  const [passphrase, setPassphrase] = useState("demo-lab-passphrase");
  const [packedEnvelope, setPackedEnvelope] = useState("");
  const [decryptedOut, setDecryptedOut] = useState("");
  const [aesError, setAesError] = useState<string | null>(null);
  const [caesarShift, setCaesarShift] = useState(13);

  async function handleEncrypt(): Promise<void> {
    setAesError(null);
    setDecryptedOut("");
    try {
      const res = await encryptAesGcmWithPassphrase(plaintext, passphrase);
      setPackedEnvelope(res.packedPayload);
    } catch (err) {
      setAesError(err instanceof Error ? err.message : "Encryption failed.");
    }
  }

  async function handleDecrypt(): Promise<void> {
    setAesError(null);
    try {
      const plain = await decryptAesGcmWithPassphrase(packedEnvelope, passphrase);
      setDecryptedOut(plain);
    } catch (err) {
      setDecryptedOut("");
      setAesError(err instanceof Error ? err.message : "Decryption failed.");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Authenticated AES-256-GCM + PBKDF2-SHA256 Playground
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="enc-plaintext" className="text-xs font-medium">
                Plaintext
              </label>
              <Input
                id="enc-plaintext"
                value={plaintext}
                onChange={(event) => {
                  setPlaintext(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="enc-passphrase" className="text-xs font-medium">
                Passphrase (PBKDF2 150k Iterations)
              </label>
              <Input
                id="enc-passphrase"
                type="password"
                autoComplete="off"
                value={passphrase}
                onChange={(event) => {
                  setPassphrase(event.target.value);
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                void handleEncrypt();
              }}
            >
              Encrypt with Fresh Salt & IV
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!packedEnvelope}
              onClick={() => {
                void handleDecrypt();
              }}
            >
              Verify Tag & Decrypt Envelope
            </Button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="enc-envelope" className="text-xs font-medium">
                Encrypted Envelope (`v1.aes256gcm.&lt;salt&gt;.&lt;iv&gt;.&lt;ciphertext&gt;`)
              </label>
              <CopyTextButton value={packedEnvelope} />
            </div>
            <textarea
              id="enc-envelope"
              rows={3}
              value={packedEnvelope}
              onChange={(event) => {
                setPackedEnvelope(event.target.value);
              }}
              placeholder="Click Encrypt to generate an authenticated AES-GCM envelope..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          {aesError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {aesError}
            </p>
          ) : null}

          {decryptedOut ? (
            <div className="rounded border border-emerald-600/30 bg-emerald-600/10 p-2.5 text-xs">
              <strong>Authenticated Decrypted Plaintext:</strong> {decryptedOut}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Legacy Caesar Shift Demo (Educational Only)</CardTitle>
            <Badge variant="destructive">Insecure — Broken Cipher</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex items-center gap-3">
            <label htmlFor="caesar-shift-input" className="font-medium">
              Shift (0–25):
            </label>
            <Input
              id="caesar-shift-input"
              type="number"
              min={0}
              max={25}
              value={caesarShift}
              onChange={(event) => {
                setCaesarShift(Number.parseInt(event.target.value || "0", 10));
              }}
              className="w-24"
            />
          </div>
          <p className="rounded border border-border bg-muted/30 p-2.5 font-mono">
            {caesarTransform(plaintext, caesarShift)}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
