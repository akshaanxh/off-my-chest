import { NextResponse } from "next/server";
import { queryAll, queryGet } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;

  const thread = await queryGet<{
    id: string;
    post_id: string;
    author_id: string;
    helper_id: string;
    helper_alias: string;
    status: string;
    created_at: string;
    post_title: string;
    post_body: string;
  }>(
    `SELECT t.id, t.post_id, t.author_id, t.helper_id, t.helper_alias, t.status, t.created_at,
            p.title as post_title, p.body as post_body
     FROM threads t
     JOIN posts p ON p.id = t.post_id
     WHERE t.id = ?`,
    [id]
  );

  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }
  if (thread.author_id !== user.id && thread.helper_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (thread.status === "blocked") {
    return NextResponse.json({ error: "Thread is closed." }, { status: 403 });
  }

  const isAuthor = thread.author_id === user.id;
  let otherProfile: {
    pen_name: string;
    bio: string;
    avatar_color: string;
  } | null = null;

  if (thread.status === "connected") {
    const otherId = isAuthor ? thread.helper_id : thread.author_id;
    const prof = await queryGet<{
      pen_name: string;
      bio: string;
      avatar_color: string;
    }>("SELECT pen_name, bio, avatar_color FROM users WHERE id = ?", [
      otherId,
    ]);
    if (prof) otherProfile = prof;
  }

  const msgRows = await queryAll<{
    id: string;
    sender_id: string;
    body: string;
    created_at: string;
  }>(
    "SELECT id, sender_id, body, created_at FROM messages WHERE thread_id = ? ORDER BY created_at ASC",
    [id]
  );

  const messages = msgRows.map((m) => ({
    id: m.id,
    body: m.body,
    createdAt: m.created_at,
    isMe: m.sender_id === user.id,
  }));

  return NextResponse.json({
    thread: {
      id: thread.id,
      postId: thread.post_id,
      postTitle: thread.post_title || thread.post_body.slice(0, 80),
      postBody: thread.post_body,
      role: isAuthor ? "author" : "helper",
      displayName:
        thread.status === "connected" && otherProfile
          ? otherProfile.pen_name
          : isAuthor
            ? thread.helper_alias
            : "Anonymous Author",
      otherProfile,
      status: thread.status,
    },
    messages,
  });
}
