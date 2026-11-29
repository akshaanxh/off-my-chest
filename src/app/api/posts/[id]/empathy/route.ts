import { NextResponse } from "next/server";
import { execute, queryGet } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json({ error: "Access blocked." }, { status: 403 });
  }
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to send empathy." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const post = await queryGet<{ id: string; empathy_count: number }>(
    "SELECT id, empathy_count FROM posts WHERE id = ? AND status = 'active'",
    [id]
  );
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const existing = await queryGet<{ post_id: string }>(
    "SELECT post_id FROM empathy_reactions WHERE post_id = ? AND user_id = ?",
    [id, user.id]
  );

  let hasReacted = false;
  let empathyCount = Number(post.empathy_count);

  if (existing) {
    await execute(
      "DELETE FROM empathy_reactions WHERE post_id = ? AND user_id = ?",
      [id, user.id]
    );
    empathyCount = Math.max(0, empathyCount - 1);
    hasReacted = false;
  } else {
    await execute(
      "INSERT INTO empathy_reactions (post_id, user_id, created_at) VALUES (?, ?, ?)",
      [id, user.id, new Date().toISOString()]
    );
    empathyCount += 1;
    hasReacted = true;
  }

  await execute("UPDATE posts SET empathy_count = ? WHERE id = ?", [
    empathyCount,
    id,
  ]);

  return NextResponse.json({ hasReacted, empathyCount });
}
