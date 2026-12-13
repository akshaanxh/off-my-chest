import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "off-my-chest.db");

declare global {
  var __omcSqlite: DatabaseSync | undefined;
  var __omcPgPool: Pool | undefined;
  var __omcInitPromise: Promise<void> | undefined;
}

export function isPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPgPool(): Pool {
  if (!globalThis.__omcPgPool) {
    globalThis.__omcPgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.DATABASE_URL?.includes("localhost") ||
        process.env.DATABASE_URL?.includes("127.0.0.1")
          ? undefined
          : { rejectUnauthorized: false },
    });
  }
  return globalThis.__omcPgPool;
}

function getSqliteDb(): DatabaseSync {
  if (!globalThis.__omcSqlite) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    globalThis.__omcSqlite = db;
  }
  return globalThis.__omcSqlite;
}

function toPgSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function initPostgresSchema(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      pen_name TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#e5988b',
      is_banned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_pen_name_lower
      ON users (LOWER(pen_name));

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT 'heavy',
      tags TEXT NOT NULL DEFAULT '[]',
      kind TEXT NOT NULL DEFAULT 'vent',
      city TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      lat DOUBLE PRECISION,
      lon DOUBLE PRECISION,
      allow_replies INTEGER NOT NULL DEFAULT 1,
      empathy_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    ALTER TABLE posts ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'vent';
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '';
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT '';
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS lon DOUBLE PRECISION;

    CREATE TABLE IF NOT EXISTS empathy_reactions (
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      helper_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      helper_alias TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'anonymous',
      created_at TEXT NOT NULL,
      UNIQUE (post_id, helper_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ip_strikes (
      ip_hash TEXT PRIMARY KEY,
      user_id TEXT,
      strike_count INTEGER NOT NULL DEFAULT 0,
      last_strike_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blocked_ips (
      ip_hash TEXT PRIMARY KEY,
      reason TEXT NOT NULL,
      blocked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function initSqliteSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      pen_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#e5988b',
      is_banned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT 'heavy',
      tags TEXT NOT NULL DEFAULT '[]',
      kind TEXT NOT NULL DEFAULT 'vent',
      city TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      lat REAL,
      lon REAL,
      allow_replies INTEGER NOT NULL DEFAULT 1,
      empathy_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS empathy_reactions (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      helper_id TEXT NOT NULL,
      helper_alias TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'anonymous',
      created_at TEXT NOT NULL,
      UNIQUE (post_id, helper_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (helper_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ip_strikes (
      ip_hash TEXT PRIMARY KEY,
      user_id TEXT,
      strike_count INTEGER NOT NULL DEFAULT 0,
      last_strike_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blocked_ips (
      ip_hash TEXT PRIMARY KEY,
      reason TEXT NOT NULL,
      blocked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  const postCols = new Set(
    (
      db.prepare("PRAGMA table_info(posts)").all() as Array<{ name: string }>
    ).map((c) => c.name)
  );
  if (!postCols.has("kind")) {
    db.exec("ALTER TABLE posts ADD COLUMN kind TEXT NOT NULL DEFAULT 'vent';");
  }
  if (!postCols.has("city")) {
    db.exec("ALTER TABLE posts ADD COLUMN city TEXT NOT NULL DEFAULT '';");
  }
  if (!postCols.has("country")) {
    db.exec("ALTER TABLE posts ADD COLUMN country TEXT NOT NULL DEFAULT '';");
  }
  if (!postCols.has("lat")) {
    db.exec("ALTER TABLE posts ADD COLUMN lat REAL;");
  }
  if (!postCols.has("lon")) {
    db.exec("ALTER TABLE posts ADD COLUMN lon REAL;");
  }
}

async function ensureReady() {
  if (!globalThis.__omcInitPromise) {
    globalThis.__omcInitPromise = (async () => {
      if (isPostgres()) {
        await initPostgresSchema(getPgPool());
      } else {
        initSqliteSchema(getSqliteDb());
      }
    })();
  }
  await globalThis.__omcInitPromise;
}

async function rawQueryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (isPostgres()) {
    const res = await getPgPool().query(toPgSql(sql), params);
    return res.rows as T[];
  }
  return getSqliteDb()
    .prepare(sql)
    .all(...params) as T[];
}

async function rawQueryGet<T>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  if (isPostgres()) {
    const res = await getPgPool().query(toPgSql(sql), params);
    return res.rows[0] as T | undefined;
  }
  return getSqliteDb()
    .prepare(sql)
    .get(...params) as T | undefined;
}

async function rawExecute(sql: string, params: unknown[] = []): Promise<void> {
  if (isPostgres()) {
    await getPgPool().query(toPgSql(sql), params);
    return;
  }
  getSqliteDb()
    .prepare(sql)
    .run(...params);
}

export async function queryAll<T>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureReady();
  return rawQueryAll<T>(sql, params);
}

export async function queryGet<T>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  await ensureReady();
  return rawQueryGet<T>(sql, params);
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<void> {
  await ensureReady();
  await rawExecute(sql, params);
}
