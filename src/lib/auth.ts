import crypto from "node:crypto";
import { cookies } from "next/headers";
import { execute, queryGet } from "./db";
import { getClientIpHash, isIpBlocked } from "./security";

export const SESSION_COOKIE_NAME = "omc_session";

export const AVATAR_COLORS = [
  "#e5988b",
  "#9ad1c2",
  "#f2c68a",
  "#d4a5c9",
  "#8fb8de",
  "#e0936d",
];

export interface AuthUser {
  id: string;
  pen_name: string;
  bio: string;
  avatar_color: string;
  is_banned: number;
  created_at: string;
}

export async function getCurrentUser(): Promise<{
  user: AuthUser | null;
  ipBlocked: boolean;
  ipHash: string;
}> {
  const ipHash = await getClientIpHash();
  if (await isIpBlocked(ipHash)) {
    return { user: null, ipBlocked: true, ipHash };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return { user: null, ipBlocked: false, ipHash };
  }

  const row = await queryGet<AuthUser & { expires_at: string }>(
    `SELECT u.id, u.pen_name, u.bio, u.avatar_color, u.is_banned, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    [token]
  );

  if (!row) {
    return { user: null, ipBlocked: false, ipHash };
  }

  if (row.is_banned || new Date(row.expires_at).getTime() < Date.now()) {
    await execute("DELETE FROM sessions WHERE token = ?", [token]);
    return { user: null, ipBlocked: Boolean(row.is_banned), ipHash };
  }

  return {
    user: {
      id: row.id,
      pen_name: row.pen_name,
      bio: row.bio,
      avatar_color: row.avatar_color,
      is_banned: row.is_banned,
      created_at: row.created_at,
    },
    ipBlocked: false,
    ipHash,
  };
}

export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + 1000 * 60 * 60 * 24 * 30
  ).toISOString();

  await execute(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
    [token, userId, expiresAt]
  );

  const isProd = process.env.NODE_ENV === "production";
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return token;
}

export async function clearSession(): Promise<void> {
  const isProd = process.env.NODE_ENV === "production";
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await execute("DELETE FROM sessions WHERE token = ?", [token]);
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
}
