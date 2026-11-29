import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { execute, queryGet } from "@/lib/db";
import { AVATAR_COLORS, createSession } from "@/lib/auth";
import { getClientIpHash, hashPassword, isIpBlocked } from "@/lib/security";

export async function POST(req: Request) {
  const ipHash = await getClientIpHash();
  if (await isIpBlocked(ipHash)) {
    return NextResponse.json(
      { error: "Access from your network has been blocked.", ipBlocked: true },
      { status: 403 }
    );
  }

  let body: { penName?: string; password?: string; bio?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const penName = (body.penName ?? "").trim();
  const password = body.password ?? "";
  const bio = (body.bio ?? "").trim().slice(0, 160);

  if (!/^[a-zA-Z0-9_]{3,24}$/.test(penName)) {
    return NextResponse.json(
      {
        error:
          "Pen name must be 3–24 characters using only letters, numbers, or underscores.",
      },
      { status: 400 }
    );
  }

  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters." },
      { status: 400 }
    );
  }

  const existing = await queryGet<{ id: string }>(
    "SELECT id FROM users WHERE LOWER(pen_name) = LOWER(?)",
    [penName]
  );
  if (existing) {
    return NextResponse.json(
      { error: "That pen name is already taken. Try another one." },
      { status: 409 }
    );
  }

  const id = crypto.randomUUID();
  const avatarColor =
    AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const now = new Date().toISOString();

  await execute(
    `INSERT INTO users (id, pen_name, password_hash, bio, avatar_color, is_banned, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    [id, penName, hashPassword(password), bio, avatarColor, now]
  );

  await createSession(id);

  return NextResponse.json(
    {
      user: {
        id,
        pen_name: penName,
        bio,
        avatar_color: avatarColor,
        created_at: now,
      },
    },
    { status: 201 }
  );
}
