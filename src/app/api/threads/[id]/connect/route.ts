import { NextResponse } from "next/server";
import { execute, queryGet } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function POST(
  req: Request,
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
  let body: {
    action?: "request" | "accept" | "decline" | "close" | "block" | "unblock";
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = body.action;
  const thread = await queryGet<{
    id: string;
    author_id: string;
    helper_id: string;
    status: string;
  }>("SELECT id, author_id, helper_id, status FROM threads WHERE id = ?", [id]);

  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }

  const isAuthor = thread.author_id === user.id;
  const isHelper = thread.helper_id === user.id;
  if (!isAuthor && !isHelper) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let nextStatus = thread.status;

  if (action === "request") {
    if (!isAuthor) {
      return NextResponse.json(
        { error: "Only the post author can initiate profile connection." },
        { status: 403 }
      );
    }
    if (thread.status !== "anonymous") {
      return NextResponse.json(
        { error: "Cannot request connection in the current state." },
        { status: 400 }
      );
    }
    nextStatus = "connect_requested";
  } else if (action === "accept") {
    if (!isHelper) {
      return NextResponse.json(
        { error: "Only the listener can accept a connection request." },
        { status: 403 }
      );
    }
    if (thread.status !== "connect_requested") {
      return NextResponse.json(
        { error: "No pending connection request." },
        { status: 400 }
      );
    }
    nextStatus = "connected";
  } else if (action === "decline") {
    if (!isHelper) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    nextStatus = "anonymous";
  } else if (action === "close") {
    nextStatus = "closed";
  } else if (action === "block") {
    if (!isAuthor) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    nextStatus = "blocked";
  } else if (action === "unblock") {
    if (!isAuthor) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    nextStatus = "anonymous";
  } else {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  await execute("UPDATE threads SET status = ? WHERE id = ?", [nextStatus, id]);
  return NextResponse.json({ status: nextStatus });
}
