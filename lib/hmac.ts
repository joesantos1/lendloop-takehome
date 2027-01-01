/**
 * HMAC-SHA256 signing for the Convex <-> n8n automation channel.
 * Uses Web Crypto so the same code runs in Convex actions/HTTP endpoints,
 * Next.js route handlers, and Node tests. The signed message is
 * `${timestamp}.${body}` and receivers reject stale timestamps, which limits
 * replay windows. Secrets always come from environment variables.
 */

const encoder = new TextEncoder();

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function signPayload(
  secret: string,
  timestamp: string,
  body: string,
): Promise<string> {
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${body}`),
  );
  return toHex(signature);
}

export async function verifyPayload(
  secret: string,
  timestamp: string,
  body: string,
  signatureHex: string,
  maxAgeSeconds = 300,
  nowMs = Date.now(),
): Promise<boolean> {
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt)) return false;
  if (Math.abs(nowMs / 1000 - sentAt) > maxAgeSeconds) return false;
  const signature = fromHex(signatureHex);
  if (!signature) return false;
  const key = await importKey(secret);
  return crypto.subtle.verify(
    "HMAC",
    key,
    signature.buffer as ArrayBuffer,
    encoder.encode(`${timestamp}.${body}`),
  );
}
