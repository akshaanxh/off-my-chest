import { execute, queryGet } from "./db";

export const COMPASSIONATE_STRIKE_1_MESSAGE =
  "We couldn't send that message. Sometimes when we lash out or speak harshly to strangers, it's because we're carrying heavy pain, anger, or loneliness of our own. You don't have to carry that alone—if you're hurting too, this space is here for you to share what you're going through. Please take a breath, be gentle with the person on the other side, and remember they came here at their lowest looking for kindness. This is your first warning; a second hurtful message will permanently block your access to Off My Chest.";

export const STRIKE_2_BLOCKED_MESSAGE =
  "Your access to Off My Chest has been permanently blocked after a second hurtful or abusive message. This sanctuary exists solely to protect people who are vulnerable and seeking kindness.";

const HATEFUL_PATTERNS: RegExp[] = [
  /\b(kill yourself|kys|go die|drop dead|end your life|nobody cares about you|no one cares about you|you deserve to die|worthless piece of|pathetic loser|you are pathetic|you're pathetic|shut up loser|nobody loves you|no one loves you)\b/i,
  /\b(f+u+c+k+\s*you|b+i+t+c+h+|c+u+n+t+|w+h+o+r+e+|s+l+u+t+|r+e+t+a+r+d+|f+a+g+g*o*t*|n+i+g+g+[ae]r*)\b/i,
  /\b(stop crying|stop whining|man up|attention seeker|fake depression|just do it already)\b/i,
];

const CRISIS_PATTERNS: RegExp[] = [
  /\b(want to die|wanna die|kill myself|end my life|suicide|suicidal|self[- ]?harm|cutting myself|don'?t want to live|better off dead|no reason to live)\b/i,
];

export function containsHatefulContent(text: string): boolean {
  const normalized = text.trim();
  return HATEFUL_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function containsCrisisSignals(text: string): boolean {
  const normalized = text.trim();
  return CRISIS_PATTERNS.some((pattern) => pattern.test(normalized));
}

export type ModerationOutcome =
  | { allowed: true; crisisNudge: boolean }
  | {
      allowed: false;
      strike: 1 | 2;
      code: "HATE_STRIKE_1" | "HATE_STRIKE_2_BLOCKED";
      message: string;
    };

export async function moderateAndRecordStrike(
  text: string,
  userId: string,
  ipHash: string
): Promise<ModerationOutcome> {
  if (!containsHatefulContent(text)) {
    return {
      allowed: true,
      crisisNudge: containsCrisisSignals(text),
    };
  }

  const now = new Date().toISOString();
  const existing = await queryGet<{ strike_count: number }>(
    "SELECT strike_count FROM ip_strikes WHERE ip_hash = ?",
    [ipHash]
  );

  const currentStrikes = existing?.strike_count ?? 0;
  const nextStrikes = currentStrikes + 1;

  if (existing) {
    await execute(
      "UPDATE ip_strikes SET strike_count = ?, user_id = ?, last_strike_at = ? WHERE ip_hash = ?",
      [nextStrikes, userId, now, ipHash]
    );
  } else {
    await execute(
      "INSERT INTO ip_strikes (ip_hash, user_id, strike_count, last_strike_at) VALUES (?, ?, ?, ?)",
      [ipHash, userId, nextStrikes, now]
    );
  }

  if (nextStrikes >= 2) {
    await execute(
      "INSERT INTO blocked_ips (ip_hash, reason, blocked_at) VALUES (?, ?, ?) ON CONFLICT (ip_hash) DO NOTHING",
      [ipHash, "Second hateful/abusive message", now]
    );

    await execute("UPDATE users SET is_banned = 1 WHERE id = ?", [userId]);
    await execute("DELETE FROM sessions WHERE user_id = ?", [userId]);

    return {
      allowed: false,
      strike: 2,
      code: "HATE_STRIKE_2_BLOCKED",
      message: STRIKE_2_BLOCKED_MESSAGE,
    };
  }

  return {
    allowed: false,
    strike: 1,
    code: "HATE_STRIKE_1",
    message: COMPASSIONATE_STRIKE_1_MESSAGE,
  };
}
