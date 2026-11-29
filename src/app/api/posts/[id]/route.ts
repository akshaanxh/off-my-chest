import { NextResponse } from "next/server";
import { execute, queryGet } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json({ error: "Access blocked." }, { status: 403 });
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const post = await queryGet<{ id: string; author_id: string }>(
    "SELECT id, author_id FROM posts WHERE id = ? AND status = 'active'",
    [id]
  );

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (post.author_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await execute("UPDATE posts SET status = 'deleted' WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}
