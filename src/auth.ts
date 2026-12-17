/**
 * 纪念日暗号验证与 HMAC-SHA256 签名 Cookie 会话管理。
 * 使用 Web Crypto API + timingSafeEqual，避免明文比较和可预测 token。
 */

const SESSION_COOKIE_NAME = "warm_letter_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 记住 1 年，手机免重复输密码

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function verifyPasscodeTimingSafe(
  provided: string,
  expected: string
): Promise<boolean> {
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided.trim())),
    crypto.subtle.digest("SHA-256", encoder.encode(expected.trim())),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

export async function createSessionToken(secret: string): Promise<string> {
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = toHex(nonceBytes.buffer);
  const issuedAt = Math.floor(Date.now() / 1000).toString(10);
  const payload = `v1.${issuedAt}.${nonce}`;

  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${toHex(sig)}`;
}

export async function verifySessionToken(
  token: string | null,
  secret: string
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;

  const [version, issuedAtStr, nonce, sigHex] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return false;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (nowSeconds - issuedAt > SESSION_MAX_AGE_SECONDS) return false;

  const providedSig = hexToBytes(sigHex);
  if (!providedSig) return false;

  const payload = `${version}.${issuedAtStr}.${nonce}`;
  const key = await importHmacKey(secret);
  const expectedSigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );

  if (providedSig.byteLength !== expectedSigBuf.byteLength) return false;
  return crypto.subtle.timingSafeEqual(providedSig, new Uint8Array(expectedSigBuf));
}

export function getSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;

  for (const rawPart of cookieHeader.split(";")) {
    const part = rawPart.trim();
    if (part.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      return decodeURIComponent(part.slice(SESSION_COOKIE_NAME.length + 1));
    }
  }
  return null;
}

export function buildSessionCookieHeader(
  token: string,
  requestUrl: URL
): string {
  const isHttps = requestUrl.protocol === "https:";
  const attributes = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}

export function buildClearSessionCookieHeader(requestUrl: URL): string {
  const isHttps = requestUrl.protocol === "https:";
  const attributes = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps) {
    attributes.push("Secure");
  }
  return attributes.join("; ");
}
