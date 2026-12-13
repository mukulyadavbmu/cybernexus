import type {
  SupportedHashAlgorithm,
  SupportedHmacAlgorithm,
} from "@/modules/toolkit/schemas/toolkit.schemas";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const b64 = btoa(binary);
  if (!urlSafe) return b64;
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64ToBytes(raw: string, urlSafe = false): Uint8Array<ArrayBuffer> {
  let clean = raw.trim().replace(/\s+/g, "");
  if (urlSafe || clean.includes("-") || clean.includes("_")) {
    clean = clean.replace(/-/g, "+").replace(/_/g, "/");
  }
  const padLen = (4 - (clean.length % 4)) % 4;
  clean += "=".repeat(padLen);
  let binary: string;
  try {
    binary = atob(clean);
  } catch {
    throw new Error("Input is not valid Base64 / Base64URL data.");
  }
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export interface DigestResult {
  algorithm: SupportedHashAlgorithm;
  hex: string;
  base64: string;
  bitLength: number;
}

export async function generateBrowserDigest(
  plaintext: string,
  algorithm: SupportedHashAlgorithm
): Promise<DigestResult> {
  if (typeof globalThis.crypto.subtle === "undefined") {
    throw new Error("Web Crypto API is unavailable in this environment.");
  }
  const data = new TextEncoder().encode(plaintext);
  const digestBuffer = await globalThis.crypto.subtle.digest(algorithm, data);
  const bytes = new Uint8Array(digestBuffer);
  return {
    algorithm,
    hex: bytesToHex(bytes),
    base64: bytesToBase64(bytes),
    bitLength: bytes.byteLength * 8,
  };
}

export interface HashIdentificationCandidate {
  format: string;
  confidence: "High" | "Possible" | "Legacy / Weak";
  notes: string;
}

export function identifyHashFormat(rawInput: string): HashIdentificationCandidate[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const matches: HashIdentificationCandidate[] = [];

  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(trimmed)) {
    matches.push({
      format: "bcrypt (Modular Crypt Format)",
      confidence: "High",
      notes: "Adaptive Blowfish-based password hash with embedded cost factor and salt.",
    });
  }
  if (/^\$argon2(id|i|d)\$v=\d+\$/.test(trimmed)) {
    matches.push({
      format: "Argon2 (argon2id / argon2i / argon2d)",
      confidence: "High",
      notes: "Modern memory-hard password hashing standard recommended by OWASP.",
    });
  }
  if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    matches.push({
      format: "JWT (Compact JWS)",
      confidence: "High",
      notes: "Three Base64URL segments (not a cryptographic hash; inspect via JWT Decoder).",
    });
  }

  if (/^[0-9a-f]{32}$/i.test(trimmed)) {
    matches.push(
      {
        format: "MD5 (128-bit hex)",
        confidence: "Legacy / Weak",
        notes: "Cryptographically broken for collisions; still seen in legacy checksums.",
      },
      {
        format: "NTLM / MD4 (128-bit hex)",
        confidence: "Possible",
        notes: "Same 128-bit hex length as MD5; context determines algorithm.",
      }
    );
  }
  if (/^[0-9a-f]{40}$/i.test(trimmed)) {
    matches.push({
      format: "SHA-1 (160-bit hex)",
      confidence: "Legacy / Weak",
      notes: "Deprecated for collision resistance; legacy Git/integrity usage.",
    });
  }
  if (/^[0-9a-f]{56}$/i.test(trimmed)) {
    matches.push({
      format: "SHA-224 / SHA3-224",
      confidence: "Possible",
      notes: "224-bit digest encoded as 56 hex characters.",
    });
  }
  if (/^[0-9a-f]{64}$/i.test(trimmed)) {
    matches.push(
      {
        format: "SHA-256",
        confidence: "High",
        notes: "Standard 256-bit SHA-2 digest (64 hex chars).",
      },
      {
        format: "SHA3-256 / BLAKE2s-256",
        confidence: "Possible",
        notes: "Alternative 256-bit cryptographic digest sharing identical hex length.",
      }
    );
  }
  if (/^[0-9a-f]{96}$/i.test(trimmed)) {
    matches.push({
      format: "SHA-384 / SHA3-384",
      confidence: "High",
      notes: "384-bit digest encoded as 96 hex characters.",
    });
  }
  if (/^[0-9a-f]{128}$/i.test(trimmed)) {
    matches.push({
      format: "SHA-512 / SHA3-512 / BLAKE2b-512",
      confidence: "High",
      notes: "512-bit digest encoded as 128 hex characters.",
    });
  }

  return matches;
}

export function encodeUtf8Base64(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes, urlSafe);
}

export function decodeUtf8Base64(encoded: string, urlSafe = false): { text: string; hex: string } {
  const bytes = base64ToBytes(encoded, urlSafe);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return {
    text,
    hex: bytesToHex(bytes),
  };
}

export interface HmacResult {
  algorithm: SupportedHmacAlgorithm;
  hex: string;
  base64: string;
  matchesExpected: boolean | null;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function generateBrowserHmac(
  message: string,
  secretKey: string,
  algorithm: SupportedHmacAlgorithm,
  expectedHexTag?: string
): Promise<HmacResult> {
  if (!secretKey) {
    throw new Error("Enter a shared HMAC secret key (stays strictly in browser memory).");
  }
  if (typeof globalThis.crypto.subtle === "undefined") {
    throw new Error("Web Crypto API is unavailable in this environment.");
  }

  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secretKey),
    { name: "HMAC", hash: { name: algorithm } },
    false,
    ["sign"]
  );

  const signature = await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(message));
  const bytes = new Uint8Array(signature);
  const hex = bytesToHex(bytes);
  const normalizedExpected = expectedHexTag?.trim().toLowerCase() ?? "";

  return {
    algorithm,
    hex,
    base64: bytesToBase64(bytes),
    matchesExpected:
      normalizedExpected.length > 0 ? constantTimeStringEqual(hex, normalizedExpected) : null,
  };
}

export interface AesGcmEncryptedPayload {
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  packedPayload: string;
}

async function deriveAesKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 150_000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usage
  );
}

/**
 * Authenticated AES-256-GCM encryption via PBKDF2-SHA256 (150k iterations, random salt & 96-bit IV).
 */
export async function encryptAesGcmWithPassphrase(
  plaintext: string,
  passphrase: string
): Promise<AesGcmEncryptedPayload> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error("Enter a demo passphrase (minimum 4 characters) for PBKDF2 key derivation.");
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKeyFromPassphrase(passphrase, salt, ["encrypt"]);
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext)
  );

  const saltBase64 = bytesToBase64(salt);
  const ivBase64 = bytesToBase64(iv);
  const ciphertextBase64 = bytesToBase64(new Uint8Array(ciphertext));

  return {
    saltBase64,
    ivBase64,
    ciphertextBase64,
    packedPayload: `v1.aes256gcm.${saltBase64}.${ivBase64}.${ciphertextBase64}`,
  };
}

export async function decryptAesGcmWithPassphrase(
  packedPayload: string,
  passphrase: string
): Promise<string> {
  if (!passphrase) {
    throw new Error("Passphrase is required for decryption.");
  }
  const parts = packedPayload.trim().split(".");
  if (parts.length !== 5 || parts[0] !== "v1" || parts[1] !== "aes256gcm") {
    throw new Error(
      "Expected packed payload format: v1.aes256gcm.<saltBase64>.<ivBase64>.<ciphertextBase64>"
    );
  }
  const salt = base64ToBytes(parts[2] ?? "");
  const iv = base64ToBytes(parts[3] ?? "");
  const ciphertext = base64ToBytes(parts[4] ?? "");

  const key = await deriveAesKeyFromPassphrase(passphrase, salt, ["decrypt"]);
  try {
    const plainBuffer = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(plainBuffer);
  } catch {
    throw new Error("Decryption failed: wrong passphrase or authentication tag mismatch.");
  }
}

export function caesarTransform(text: string, shift: number): string {
  const normalizedShift = ((shift % 26) + 26) % 26;
  return text.replace(/[A-Za-z]/g, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + normalizedShift) % 26) + base);
  });
}
