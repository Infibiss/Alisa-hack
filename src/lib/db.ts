import path from "node:path";
import { createRequire } from "node:module";
import { calculateReadiness, mergeMetrics, type ScoreMetrics } from "@/lib/readiness";

export type SourceType = "text" | "pdf" | "image";
export type Difficulty = "base" | "medium" | "hard";

export type TopicDashboardItem = {
  id: number;
  name: string;
  summary: string;
  readiness: number;
  accuracy: number;
  depth: number;
  confidence: number;
  attempts: number;
  updatedAt: string;
};

export type WeakSpot = {
  id: number;
  topicId: number | null;
  conceptName: string;
  note: string;
  failCount: number;
  lastSeenAt: string;
};

export type QuestionPoolItem = {
  id: number;
  topicId: number;
  text: string;
  expectedAnswer: string;
  difficulty: Difficulty;
};

type Row = Record<string, unknown>;

let singleton: AppDb | null = null;
const require = createRequire(import.meta.url);
let DatabaseSyncConstructor: typeof import("node:sqlite").DatabaseSync | null = null;

function getDatabaseSync() {
  if (!DatabaseSyncConstructor) {
    const sqlite = require("node:sqlite") as typeof import("node:sqlite");
    DatabaseSyncConstructor = sqlite.DatabaseSync;
  }
  return DatabaseSyncConstructor;
}

export class AppDb {
  private readonly db: import("node:sqlite").DatabaseSync;

  constructor(location: string) {
    const DatabaseSync = getDatabaseSync();
    this.db = new DatabaseSync(location);
    this.initialize();
  }

  close() {
    this.db.close();
  }

  private initialize() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS user_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        display_name TEXT NOT NULL DEFAULT 'Student',
        preferred_style TEXT NOT NULL DEFAULT 'strict',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT OR IGNORE INTO user_profile (id) VALUES (1);

      CREATE TABLE IF NOT EXISTS materials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        source_type TEXT NOT NULL,
        mime_type TEXT,
        raw_text TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        material_id INTEGER,
        name TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        readiness INTEGER NOT NULL DEFAULT 0,
        accuracy INTEGER NOT NULL DEFAULT 0,
        depth INTEGER NOT NULL DEFAULT 0,
        confidence INTEGER NOT NULL DEFAULT 0,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(material_id) REFERENCES materials(id)
      );

      CREATE TABLE IF NOT EXISTS material_chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        material_id INTEGER NOT NULL,
        topic_id INTEGER,
        position INTEGER NOT NULL,
        text TEXT NOT NULL,
        FOREIGN KEY(material_id) REFERENCES materials(id),
        FOREIGN KEY(topic_id) REFERENCES topics(id)
      );

      CREATE TABLE IF NOT EXISTS question_pool (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        expected_answer TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(topic_id) REFERENCES topics(id)
      );

      CREATE TABLE IF NOT EXISTS exam_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        focus TEXT,
        started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        finished_at TEXT
      );

      CREATE TABLE IF NOT EXISTS answer_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER,
        topic_id INTEGER,
        question_id INTEGER,
        transcript TEXT NOT NULL,
        accuracy INTEGER NOT NULL,
        depth INTEGER NOT NULL,
        confidence INTEGER NOT NULL,
        feedback TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(session_id) REFERENCES exam_sessions(id),
        FOREIGN KEY(topic_id) REFERENCES topics(id),
        FOREIGN KEY(question_id) REFERENCES question_pool(id)
      );

      CREATE TABLE IF NOT EXISTS readiness_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER NOT NULL,
        accuracy INTEGER NOT NULL,
        depth INTEGER NOT NULL,
        confidence INTEGER NOT NULL,
        readiness INTEGER NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(topic_id) REFERENCES topics(id)
      );

      CREATE TABLE IF NOT EXISTS weak_spots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER,
        concept_name TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        fail_count INTEGER NOT NULL DEFAULT 1,
        last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(topic_id) REFERENCES topics(id)
      );

      CREATE TABLE IF NOT EXISTS revision_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scheduled_for TEXT NOT NULL,
        focus TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'planned',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS voice_samples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        consent_text TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  saveMaterial(input: { title: string; sourceType: SourceType; text: string; mimeType?: string | null }) {
    const result = this.db
      .prepare("INSERT INTO materials (title, source_type, raw_text, mime_type) VALUES (?, ?, ?, ?)")
      .run(input.title, input.sourceType, input.text, input.mimeType ?? null);
    return Number(result.lastInsertRowid);
  }

  upsertTopic(input: { materialId: number | null; name: string; summary: string }) {
    const existing = this.db
      .prepare("SELECT id FROM topics WHERE name = ? AND (material_id IS ? OR material_id = ?) LIMIT 1")
      .get(input.name, input.materialId, input.materialId) as Row | undefined;
    if (existing?.id) return Number(existing.id);

    const result = this.db
      .prepare("INSERT INTO topics (material_id, name, summary) VALUES (?, ?, ?)")
      .run(input.materialId, input.name, input.summary);
    return Number(result.lastInsertRowid);
  }

  addChunk(input: { materialId: number; topicId?: number | null; position: number; text: string }) {
    const result = this.db
      .prepare("INSERT INTO material_chunks (material_id, topic_id, position, text) VALUES (?, ?, ?, ?)")
      .run(input.materialId, input.topicId ?? null, input.position, input.text);
    return Number(result.lastInsertRowid);
  }

  createQuestion(input: {
    topicId: number;
    text: string;
    expectedAnswer: string;
    difficulty: Difficulty;
  }) {
    const result = this.db
      .prepare("INSERT INTO question_pool (topic_id, text, expected_answer, difficulty) VALUES (?, ?, ?, ?)")
      .run(input.topicId, input.text, input.expectedAnswer, input.difficulty);
    return Number(result.lastInsertRowid);
  }

  getQuestionPool(topicId?: number): QuestionPoolItem[] {
    const rows = (topicId
      ? this.db
          .prepare("SELECT id, topic_id, text, expected_answer, difficulty FROM question_pool WHERE topic_id = ?")
          .all(topicId)
      : this.db.prepare("SELECT id, topic_id, text, expected_answer, difficulty FROM question_pool").all()) as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      topicId: Number(row.topic_id),
      text: String(row.text),
      expectedAnswer: String(row.expected_answer),
      difficulty: row.difficulty as Difficulty
    }));
  }

  getQuestion(questionId: number): QuestionPoolItem | null {
    const row = this.db
      .prepare("SELECT id, topic_id, text, expected_answer, difficulty FROM question_pool WHERE id = ?")
      .get(questionId) as Row | undefined;
    if (!row) return null;
    return {
      id: Number(row.id),
      topicId: Number(row.topic_id),
      text: String(row.text),
      expectedAnswer: String(row.expected_answer),
      difficulty: row.difficulty as Difficulty
    };
  }

  getChunks() {
    const rows = this.db
      .prepare("SELECT id, topic_id, text FROM material_chunks ORDER BY position ASC")
      .all() as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      topicId: row.topic_id === null ? null : Number(row.topic_id),
      text: String(row.text)
    }));
  }

  getTopicDashboard(): TopicDashboardItem[] {
    const rows = this.db
      .prepare(
        "SELECT id, name, summary, readiness, accuracy, depth, confidence, attempts, updated_at FROM topics ORDER BY readiness ASC, updated_at DESC"
      )
      .all() as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      summary: String(row.summary),
      readiness: Number(row.readiness),
      accuracy: Number(row.accuracy),
      depth: Number(row.depth),
      confidence: Number(row.confidence),
      attempts: Number(row.attempts),
      updatedAt: String(row.updated_at)
    }));
  }

  updateTopicReadiness(topicId: number, metrics: ScoreMetrics, reason = "") {
    const previous = this.db
      .prepare("SELECT accuracy, depth, confidence, attempts FROM topics WHERE id = ?")
      .get(topicId) as Row | undefined;
    if (!previous) throw new Error(`Topic ${topicId} does not exist`);

    const hasPreviousAttempts = Number(previous.attempts) > 0;
    const merged = hasPreviousAttempts
      ? mergeMetrics(
          {
            accuracy: Number(previous.accuracy),
            depth: Number(previous.depth),
            confidence: Number(previous.confidence)
          },
          metrics
        )
      : metrics;
    const readiness = calculateReadiness(merged);
    this.db
      .prepare(
        "UPDATE topics SET accuracy = ?, depth = ?, confidence = ?, readiness = ?, attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      )
      .run(merged.accuracy, merged.depth, merged.confidence, readiness, topicId);
    this.db
      .prepare(
        "INSERT INTO readiness_ledger (topic_id, accuracy, depth, confidence, readiness, reason) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(topicId, merged.accuracy, merged.depth, merged.confidence, readiness, reason);
    return { ...merged, readiness };
  }

  logAnswerAttempt(input: {
    sessionId?: number | null;
    topicId?: number | null;
    questionId?: number | null;
    transcript: string;
    metrics: ScoreMetrics;
    feedback: string;
  }) {
    const result = this.db
      .prepare(
        "INSERT INTO answer_attempts (session_id, topic_id, question_id, transcript, accuracy, depth, confidence, feedback) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(
        input.sessionId ?? null,
        input.topicId ?? null,
        input.questionId ?? null,
        input.transcript,
        input.metrics.accuracy,
        input.metrics.depth,
        input.metrics.confidence,
        input.feedback
      );
    return Number(result.lastInsertRowid);
  }

  createExamSession(focus: string | null) {
    const result = this.db.prepare("INSERT INTO exam_sessions (focus) VALUES (?)").run(focus);
    return Number(result.lastInsertRowid);
  }

  logWeakSpot(input: { topicId?: number | null; conceptName: string; note?: string }) {
    const existing = this.db
      .prepare(
        "SELECT id FROM weak_spots WHERE lower(concept_name) = lower(?) AND (topic_id IS ? OR topic_id = ?) LIMIT 1"
      )
      .get(input.conceptName, input.topicId ?? null, input.topicId ?? null) as Row | undefined;
    if (existing?.id) {
      this.db
        .prepare(
          "UPDATE weak_spots SET fail_count = fail_count + 1, note = ?, last_seen_at = CURRENT_TIMESTAMP WHERE id = ?"
        )
        .run(input.note ?? "", Number(existing.id));
      return Number(existing.id);
    }
    const result = this.db
      .prepare("INSERT INTO weak_spots (topic_id, concept_name, note) VALUES (?, ?, ?)")
      .run(input.topicId ?? null, input.conceptName, input.note ?? "");
    return Number(result.lastInsertRowid);
  }

  listWeakSpots(limit = 10): WeakSpot[] {
    const rows = this.db
      .prepare(
        "SELECT id, topic_id, concept_name, note, fail_count, last_seen_at FROM weak_spots ORDER BY fail_count DESC, last_seen_at DESC LIMIT ?"
      )
      .all(limit) as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      topicId: row.topic_id === null ? null : Number(row.topic_id),
      conceptName: String(row.concept_name),
      note: String(row.note),
      failCount: Number(row.fail_count),
      lastSeenAt: String(row.last_seen_at)
    }));
  }

  getReadinessLedger() {
    return this.db
      .prepare(
        "SELECT topic_id as topicId, accuracy, depth, confidence, readiness, reason, created_at as createdAt FROM readiness_ledger ORDER BY created_at ASC"
      )
      .all() as Row[];
  }

  scheduleRevision(input: { scheduledFor: string; focus: string }) {
    const result = this.db
      .prepare("INSERT INTO revision_schedules (scheduled_for, focus) VALUES (?, ?)")
      .run(input.scheduledFor, input.focus);
    return Number(result.lastInsertRowid);
  }

  listRevisionSchedules() {
    return this.db
      .prepare("SELECT id, scheduled_for as scheduledFor, focus, status, created_at as createdAt FROM revision_schedules")
      .all() as Row[];
  }

  saveVoiceSample(input: { label: string; consentText: string; fileName: string; mimeType: string }) {
    const result = this.db
      .prepare("INSERT INTO voice_samples (label, consent_text, file_name, mime_type) VALUES (?, ?, ?, ?)")
      .run(input.label, input.consentText, input.fileName, input.mimeType);
    return Number(result.lastInsertRowid);
  }
}

export function createInMemoryDb() {
  return new AppDb(":memory:");
}

export function getDb() {
  if (!singleton) {
    const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "alisa-revise.sqlite");
    singleton = new AppDb(dbPath);
  }
  return singleton;
}
