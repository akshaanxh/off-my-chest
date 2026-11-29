import crypto from "node:crypto";
import { headers } from "next/headers";
import { queryGet } from "./db";

const IP_SALT =
  process.env.OMC_IP_SALT || "off-my-chest-local-privacy-salt-change-in-prod";

export async function getClientIpHash(): Promise<string> {
  const hdrs = await headers();
  const forwardedFor = hdrs.get("x-forwarded-for");
  const realIp = hdrs.get("x-real-ip");
  const rawIp =
    forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "127.0.0.1";

  return crypto
    .createHash("sha256")
    .update(`${IP_SALT}:${rawIp}`)
    .digest("hex");
}

export async function isIpBlocked(ipHash: string): Promise<boolean> {
  const row = await queryGet<{ ip_hash: string }>(
    "SELECT ip_hash FROM blocked_ips WHERE ip_hash = ?",
    [ipHash]
  );
  return Boolean(row);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}
