import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

export interface MoodEntry {
  id: number;
  profile_id: string;
  date: string;
  mood_score: number | null;
  mood_label: string | null;
  free_text: string | null;
  sentiment_score: number | null;
  topics: string | null;
  session_duration_mins: number | null;
  created_at: string;
}

export interface WeeklySummary {
  id: number;
  profile_id: string;
  week_start: string;
  avg_mood: number | null;
  mood_trend: string | null;
  dominant_emotion: string | null;
  topics_this_week: string | null;
  flags: string | null;
  parent_digest: string | null;
  sent_at: string | null;
}

function resolveDbPath(): string {
  const dbEnv = process.env.MOOD_JOURNAL_DB ?? '~/.ai-mood-journal/journal.sqlite';
  return dbEnv.startsWith('~')
    ? path.join(os.homedir(), dbEnv.slice(1))
    : dbEnv;
}

function openDb(): Database.Database {
  const dbPath = resolveDbPath();
  const dbDir = path.dirname(dbPath);
  fs.mkdirSync(dbDir, { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS mood_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT NOT NULL,
      date TEXT NOT NULL,
      mood_score INTEGER,
      mood_label TEXT,
      free_text TEXT,
      sentiment_score REAL,
      topics TEXT,
      session_duration_mins INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weekly_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT NOT NULL,
      week_start TEXT NOT NULL,
      avg_mood REAL,
      mood_trend TEXT,
      dominant_emotion TEXT,
      topics_this_week TEXT,
      flags TEXT,
      parent_digest TEXT,
      sent_at TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_entries_profile_date ON mood_entries(profile_id, date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_summaries_profile_week ON weekly_summaries(profile_id, week_start);
  `);
}

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    _db = openDb();
    initSchema(_db);
  }
  return _db;
}

export function upsertMoodEntry(entry: Omit<MoodEntry, 'id' | 'created_at'>): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO mood_entries (profile_id, date, mood_score, mood_label, free_text, sentiment_score, topics, session_duration_mins)
    VALUES (@profile_id, @date, @mood_score, @mood_label, @free_text, @sentiment_score, @topics, @session_duration_mins)
    ON CONFLICT(profile_id, date) DO UPDATE SET
      mood_score = excluded.mood_score,
      mood_label = excluded.mood_label,
      free_text = excluded.free_text,
      sentiment_score = excluded.sentiment_score,
      topics = excluded.topics,
      session_duration_mins = excluded.session_duration_mins
  `).run(entry);
}

export function getEntriesForProfile(profileId: string, days: number): MoodEntry[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM mood_entries
    WHERE profile_id = ?
      AND date >= date('now', ? || ' days')
    ORDER BY date ASC
  `).all(profileId, `-${days}`) as MoodEntry[];
}

export function getRecentEntries(profileId: string, limit: number): MoodEntry[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM mood_entries
    WHERE profile_id = ?
    ORDER BY date DESC
    LIMIT ?
  `).all(profileId, limit) as MoodEntry[];
}

export function getEntriesForWeek(profileId: string, weekStart: string): MoodEntry[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM mood_entries
    WHERE profile_id = ?
      AND date >= ?
      AND date < date(?, '+7 days')
    ORDER BY date ASC
  `).all(profileId, weekStart, weekStart) as MoodEntry[];
}

export function upsertWeeklySummary(summary: Omit<WeeklySummary, 'id'>): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO weekly_summaries (profile_id, week_start, avg_mood, mood_trend, dominant_emotion, topics_this_week, flags, parent_digest, sent_at)
    VALUES (@profile_id, @week_start, @avg_mood, @mood_trend, @dominant_emotion, @topics_this_week, @flags, @parent_digest, @sent_at)
    ON CONFLICT(profile_id, week_start) DO UPDATE SET
      avg_mood = excluded.avg_mood,
      mood_trend = excluded.mood_trend,
      dominant_emotion = excluded.dominant_emotion,
      topics_this_week = excluded.topics_this_week,
      flags = excluded.flags,
      parent_digest = excluded.parent_digest,
      sent_at = COALESCE(weekly_summaries.sent_at, excluded.sent_at)
  `).run(summary);
}

export function getWeeklySummary(profileId: string, weekStart: string): WeeklySummary | null {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM weekly_summaries
    WHERE profile_id = ? AND week_start = ?
  `).get(profileId, weekStart) as WeeklySummary | null;
}

export function markSummarySent(profileId: string, weekStart: string): void {
  const db = getDb();
  db.prepare(`
    UPDATE weekly_summaries
    SET sent_at = datetime('now')
    WHERE profile_id = ? AND week_start = ?
  `).run(profileId, weekStart);
}
