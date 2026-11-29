import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { execute, queryGet } from "@/lib/db";
import { clearSession, getCurrentUser } from "@/lib/auth";
import { moderateAndRecordStrike } from "@/lib/moderation";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, ipBlocked, ipHash } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json(
      { error: "Access blocked.", ipBlocked: true },
      { status: 403 }
    );
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: { body?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const text = (body.body ?? "").trim();
  if (!text) {
    return NextResponse.json(
      { error: "Message cannot be empty." },
      { status: 400 }
    );
  }
  if (text.length > 2000) {
    return NextResponse.json(
      { error: "Message is too long (max 2,000 characters)." },
      { status: 400 }
    );
  }

  const thread = await queryGet<{
    id: string;
    author_id: string;
    helper_id: string;
    status: string;
  }>("SELECT id, author_id, helper_id, status FROM threads WHERE id = ?", [id]);

  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }
  if (thread.author_id !== user.id && thread.helper_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (thread.status === "closed" || thread.status === "blocked") {
    return NextResponse.json(
      { error: "This conversation has been closed." },
      { status: 400 }
    );
  }

  const modResult = await moderateAndRecordStrike(text, user.id, ipHash);
  if (!modResult.allowed) {
    if (modResult.strike === 2) {
      await clearSession();
      return NextResponse.json(
        { error: modResult.message, code: modResult.code, ipBlocked: true },
        { status: 403 }
      );
    }
    return NextResponse.json(
      {
        error: modResult.message,
        code: modResult.code,
        strike: modResult.strike,
      },
      { status: 422 }
    );
  }

  const msgId = crypto.randomUUID();
  const now = new Date().toISOString();
  await execute(
    "INSERT INTO messages (id, thread_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
    [msgId, id, user.id, text, now]
  );

  return NextResponse.json(
    {
      message: {
        id: msgId,
        body: text,
        createdAt: now,
        isMe: true,
      },
    },
    { status: 201 }
  );
}
