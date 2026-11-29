import { NextResponse } from "next/server";
import { queryGet } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { getClientIpHash, isIpBlocked, verifyPassword } from "@/lib/security";

export async function POST(req: Request) {
  const ipHash = await getClientIpHash();
  if (await isIpBlocked(ipHash)) {
    return NextResponse.json(
      { error: "Access from your network has been blocked.", ipBlocked: true },
      { status: 403 }
    );
  }

  let body: { penName?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const penName = (body.penName ?? "").trim();
  const password = body.password ?? "";

  const user = await queryGet<{
    id: string;
    pen_name: string;
    password_hash: string;
    bio: string;
    avatar_color: string;
    is_banned: number;
    created_at: string;
  }>(
    "SELECT id, pen_name, password_hash, bio, avatar_color, is_banned, created_at FROM users WHERE LOWER(pen_name) = LOWER(?)",
    [penName]
  );

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json(
      { error: "Incorrect pen name or password." },
      { status: 401 }
    );
  }

  if (user.is_banned) {
    return NextResponse.json(
      { error: "This account has been permanently blocked.", ipBlocked: true },
      { status: 403 }
    );
  }

  await createSession(user.id);

  return NextResponse.json({
    user: {
      id: user.id,
      pen_name: user.pen_name,
      bio: user.bio,
      avatar_color: user.avatar_color,
      created_at: user.created_at,
    },
  });
}
