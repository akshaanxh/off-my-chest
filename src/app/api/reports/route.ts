import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { execute } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function POST(req: Request) {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json({ error: "Access blocked." }, { status: 403 });
  }
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    targetType?: "post" | "thread";
    targetId?: string;
    reason?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const targetType = body.targetType === "thread" ? "thread" : "post";
  const targetId = (body.targetId ?? "").trim();
  const reason = (body.reason ?? "Harmful or unsafe content")
    .trim()
    .slice(0, 300);

  if (!targetId) {
    return NextResponse.json({ error: "Missing targetId." }, { status: 400 });
  }

  await execute(
    "INSERT INTO reports (id, reporter_id, target_type, target_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      crypto.randomUUID(),
      user.id,
      targetType,
      targetId,
      reason,
      new Date().toISOString(),
    ]
  );

  return NextResponse.json({ ok: true });
}
