import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json(
      { user: null, ipBlocked: true },
      { status: 403 }
    );
  }
  return NextResponse.json({ user, ipBlocked: false });
}
