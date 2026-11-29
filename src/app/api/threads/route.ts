import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { execute, queryAll, queryGet } from "@/lib/db";
import { clearSession, getCurrentUser } from "@/lib/auth";
import { moderateAndRecordStrike } from "@/lib/moderation";

export async function GET() {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json(
      { error: "Access blocked.", ipBlocked: true },
      { status: 403 }
    );
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await queryAll<{
    id: string;
    post_id: string;
    author_id: string;
    helper_id: string;
    helper_alias: string;
    status: string;
    created_at: string;
    post_title: string;
    post_body: string;
    last_message: string | null;
    last_message_at: string | null;
  }>(
    `SELECT t.id, t.post_id, t.author_id, t.helper_id, t.helper_alias, t.status, t.created_at,
            p.title as post_title, p.body as post_body,
            (SELECT body FROM messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
            (SELECT created_at FROM messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at
     FROM threads t
     JOIN posts p ON p.id = t.post_id
     WHERE (t.author_id = ? OR (t.helper_id = ? AND t.status != 'blocked'))
     ORDER BY COALESCE((SELECT created_at FROM messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1), t.created_at) DESC`,
    [user.id, user.id]
  );

  const threads = await Promise.all(
    rows.map(async (row) => {
      const isAuthor = row.author_id === user.id;
      let otherProfile: {
        pen_name: string;
        bio: string;
        avatar_color: string;
      } | null = null;

      if (row.status === "connected") {
        const otherId = isAuthor ? row.helper_id : row.author_id;
        const prof = await queryGet<{
          pen_name: string;
          bio: string;
          avatar_color: string;
        }>("SELECT pen_name, bio, avatar_color FROM users WHERE id = ?", [
          otherId,
        ]);
        if (prof) {
          otherProfile = prof;
        }
      }

      return {
        id: row.id,
        postId: row.post_id,
        postTitle: row.post_title || row.post_body.slice(0, 60),
        role: isAuthor ? "author" : "helper",
        displayName:
          row.status === "connected" && otherProfile
            ? otherProfile.pen_name
            : isAuthor
              ? row.helper_alias
              : "Anonymous Author",
        otherProfile,
        status: row.status,
        lastMessage: row.last_message ?? "",
        lastMessageAt: row.last_message_at ?? row.created_at,
      };
    })
  );

  return NextResponse.json({ threads });
}

export async function POST(req: Request) {
  const { user, ipBlocked, ipHash } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json(
      { error: "Access blocked.", ipBlocked: true },
      { status: 403 }
    );
  }
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in with a pen name to reach out." },
      { status: 401 }
    );
  }

  let body: { postId?: string; message?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const postId = body.postId ?? "";
  const messageText = (body.message ?? "").trim();

  if (messageText.length < 2) {
    return NextResponse.json(
      { error: "Please write a supportive message before sending." },
      { status: 400 }
    );
  }
  if (messageText.length > 2000) {
    return NextResponse.json(
      { error: "Message is too long (max 2,000 characters)." },
      { status: 400 }
    );
  }

  const modResult = await moderateAndRecordStrike(
    messageText,
    user.id,
    ipHash
  );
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

  const post = await queryGet<{
    id: string;
    author_id: string;
    allow_replies: number;
    status: string;
  }>(
    "SELECT id, author_id, allow_replies, status FROM posts WHERE id = ? AND status = 'active'",
    [postId]
  );

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (!post.allow_replies) {
    return NextResponse.json(
      { error: "This post is marked as Vent Only (replies disabled)." },
      { status: 400 }
    );
  }
  if (post.author_id === user.id) {
    return NextResponse.json(
      { error: "You cannot start a support thread on your own post." },
      { status: 400 }
    );
  }

  const existingThread = await queryGet<{ id: string; status: string }>(
    "SELECT id, status FROM threads WHERE post_id = ? AND helper_id = ?",
    [postId, user.id]
  );

  if (existingThread) {
    if (existingThread.status === "blocked") {
      return NextResponse.json(
        { error: "This conversation has been closed." },
        { status: 403 }
      );
    }
    const msgId = crypto.randomUUID();
    await execute(
      "INSERT INTO messages (id, thread_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
      [
        msgId,
        existingThread.id,
        user.id,
        messageText,
        new Date().toISOString(),
      ]
    );
    return NextResponse.json({ threadId: existingThread.id });
  }

  const countRow = await queryGet<{ cnt: number | string }>(
    "SELECT COUNT(*) as cnt FROM threads WHERE post_id = ?",
    [postId]
  );
  const helperAlias = `Listener #${Number(countRow?.cnt ?? 0) + 1}`;
  const threadId = crypto.randomUUID();
  const now = new Date().toISOString();

  await execute(
    `INSERT INTO threads (id, post_id, author_id, helper_id, helper_alias, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'anonymous', ?)`,
    [threadId, postId, post.author_id, user.id, helperAlias, now]
  );

  await execute(
    "INSERT INTO messages (id, thread_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
    [crypto.randomUUID(), threadId, user.id, messageText, now]
  );

  return NextResponse.json({ threadId }, { status: 201 });
}
