/**
 * AES-256-GCM symmetric encryption for API keys & platform OAuth tokens.
 * Upgraded from QuantumWeaveDev26/Social-growth/web/src/lib/crypto.ts.
 */
import crypto from "node:crypto";

function keyMaterial(): Buffer {
  const raw =
    process.env.TOKEN_SECRET ||
    process.env.AUTH_SECRET ||
    "ContentFlow-os-local-dev-vault-key-v2";
  return crypto.createHash("sha256").update(raw).digest();
}

export function sealSecret(plain: string): string {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyMaterial(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString("base64url")).join(".");
}

export function openSecret(sealed: string | undefined | null): string {
  if (!sealed) return "";
  const parts = sealed.split(".");
  if (parts.length !== 3) return "";
  try {
    const [iv, tag, enc] = parts.map((p) => Buffer.from(p, "base64url"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", keyMaterial(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function maskSecret(plain: string): string {
  if (!plain) return "";
  if (plain.length <= 8) return "••••••••";
  return `${plain.slice(0, 4)}••••${plain.slice(-4)}`;
}
