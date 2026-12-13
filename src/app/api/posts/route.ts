import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { execute, queryAll } from "@/lib/db";
import { clearSession, getCurrentUser } from "@/lib/auth";
import { moderateAndRecordStrike } from "@/lib/moderation";

function resolveCountryName(code: string): string {
  const clean = code.trim().toUpperCase();
  if (!clean || clean === "XX" || clean === "T1" || clean.length !== 2) {
    return "";
  }
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return names.of(clean) || clean;
  } catch {
    return clean;
  }
}

function decodeHeaderCity(raw: string | null): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw).trim().slice(0, 80);
  } catch {
    return raw.trim().slice(0, 80);
  }
}

function extractGeoLocation(hdrs: Headers): {
  city: string;
  country: string;
  lat: number | null;
  lon: number | null;
} {
  const countryCode =
    hdrs.get("x-vercel-ip-country") ||
    hdrs.get("cf-ipcountry") ||
    hdrs.get("x-country-code") ||
    "";
  const country = resolveCountryName(countryCode);

  const city = decodeHeaderCity(
    hdrs.get("x-vercel-ip-city") || hdrs.get("cf-ipcity") || hdrs.get("x-city")
  );

  const rawLat = Number.parseFloat(hdrs.get("x-vercel-ip-latitude") || "");
  const rawLon = Number.parseFloat(hdrs.get("x-vercel-ip-longitude") || "");
  let lat: number | null = null;
  let lon: number | null = null;
  if (
    Number.isFinite(rawLat) &&
    Number.isFinite(rawLon) &&
    rawLat >= -85 &&
    rawLat <= 85 &&
    rawLon >= -180 &&
    rawLon <= 180
  ) {
    // Small privacy jitter (~15km) so clouds float over the writer's metro area without exposing exact location
    lat = Math.max(-72, Math.min(72, rawLat + (Math.random() - 0.5) * 0.36));
    lon = (((rawLon + (Math.random() - 0.5) * 0.36 + 540) % 360) - 180);
  }

  return { city, country, lat, lon };
}

export async function GET(req: Request) {
  const { user, ipBlocked } = await getCurrentUser();
  if (ipBlocked) {
    return NextResponse.json(
      { error: "Access blocked.", ipBlocked: true },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const tagFilter = searchParams.get("tag")?.trim() || "";
  const needsListener = searchParams.get("needsListener") === "1";
  const mineOnly = searchParams.get("mine") === "1";

  const rows = await queryAll<{
    id: string;
    author_id: string;
    title: string;
    body: string;
    mood: string;
    tags: string;
    kind: string;
    city: string;
    country: string;
    lat: number | null;
    lon: number | null;
    allow_replies: number;
    empathy_count: number;
    created_at: string;
    reply_count: number | string;
  }>(
    `SELECT p.id, p.author_id, p.title, p.body, p.mood, p.tags,
            p.kind, p.city, p.country, p.lat, p.lon, p.allow_replies,
            p.empathy_count, p.created_at,
            (SELECT COUNT(*) FROM threads t WHERE t.post_id = p.id AND t.status != 'blocked') as reply_count
     FROM posts p
     WHERE p.status = 'active'
     ORDER BY p.created_at DESC
     LIMIT 100`
  );

  let reactedPostIds = new Set<string>();
  let existingThreadByPost = new Map<string, string>();
  if (user) {
    const reactions = await queryAll<{ post_id: string }>(
      "SELECT post_id FROM empathy_reactions WHERE user_id = ?",
      [user.id]
    );
    reactedPostIds = new Set(reactions.map((r) => r.post_id));

    const userThreads = await queryAll<{ id: string; post_id: string }>(
      "SELECT id, post_id FROM threads WHERE helper_id = ?",
      [user.id]
    );
    existingThreadByPost = new Map(userThreads.map((t) => [t.post_id, t.id]));
  }

  const posts = rows
    .map((row) => {
      let parsedTags: string[] = [];
      try {
        parsedTags = JSON.parse(row.tags);
      } catch {
        parsedTags = [];
      }
      return {
        id: row.id,
        title: row.title,
        body: row.body,
        mood: row.mood,
        tags: parsedTags,
        kind: row.kind === "positive" ? "positive" : "vent",
        city: row.city || "",
        country: row.country || "",
        lat: typeof row.lat === "number" ? row.lat : null,
        lon: typeof row.lon === "number" ? row.lon : null,
        allowReplies: Boolean(row.allow_replies),
        empathyCount: Number(row.empathy_count),
        replyCount: Number(row.reply_count),
        createdAt: row.created_at,
        isMine: user ? row.author_id === user.id : false,
        hasReacted: reactedPostIds.has(row.id),
        myThreadId: existingThreadByPost.get(row.id) ?? null,
      };
    })
    .filter((p) => {
      if (mineOnly && !p.isMine) return false;
      if (needsListener && (!p.allowReplies || p.replyCount > 0)) return false;
      if (tagFilter && !p.tags.includes(tagFilter)) return false;
      return true;
    });

  return NextResponse.json({ posts });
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
      { error: "Please sign in with a pen name to share a post." },
      { status: 401 }
    );
  }

  let body: {
    title?: string;
    body?: string;
    mood?: string;
    tags?: string[];
    kind?: string;
    allowReplies?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const kind = body.kind === "positive" ? "positive" : "vent";
  const title = (body.title ?? "").trim().slice(0, 120);
  const content = (body.body ?? "").trim();
  const mood = (
    body.mood ?? (kind === "positive" ? "hopeful" : "heavy")
  )
    .trim()
    .slice(0, 32);
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 3)
    : [];
  const allowReplies = kind === "positive" ? false : body.allowReplies !== false;

  if (content.length < 10) {
    return NextResponse.json(
      { error: "Please write at least 10 characters to share what's on your chest." },
      { status: 400 }
    );
  }
  if (content.length > 4000) {
    return NextResponse.json(
      { error: "Post is too long (max 4,000 characters)." },
      { status: 400 }
    );
  }

  const modResult = await moderateAndRecordStrike(
    `${title}\n${content}`,
    user.id,
    ipHash
  );
  if (!modResult.allowed) {
    if (modResult.strike === 2) {
      await clearSession();
      return NextResponse.json(
        {
          error: modResult.message,
          code: modResult.code,
          ipBlocked: true,
        },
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

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const geo = extractGeoLocation(req.headers);

  await execute(
    `INSERT INTO posts (id, author_id, title, body, mood, tags, kind, city, country, lat, lon, allow_replies, empathy_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', ?)`,
    [
      id,
      user.id,
      title,
      content,
      mood,
      JSON.stringify(tags),
      kind,
      geo.city,
      geo.country,
      geo.lat,
      geo.lon,
      allowReplies ? 1 : 0,
      now,
    ]
  );

  return NextResponse.json(
    {
      post: {
        id,
        title,
        body: content,
        mood,
        tags,
        kind,
        city: geo.city,
        country: geo.country,
        lat: geo.lat,
        lon: geo.lon,
        allowReplies,
        empathyCount: 0,
        replyCount: 0,
        createdAt: now,
        isMine: true,
        hasReacted: false,
        myThreadId: null,
      },
      crisisNudge: modResult.crisisNudge,
    },
    { status: 201 }
  );
}
