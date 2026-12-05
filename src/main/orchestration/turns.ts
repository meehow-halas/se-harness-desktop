import type { Db } from '../db/database';
import { isRecord } from './json';

// The last turn end of a session (016): when it ended and the last assistant reply from the turn-end hook payload.
// Transcripts are never read (013).
export interface TurnEnd {
  endedAt: string;
  lastReply: string | null;
}

export class TurnStore {
  constructor(private readonly db: Db) {}

  record(sessionId: string, endedAt: string, lastReply: string | null): void {
    this.db
      .prepare(
        `INSERT INTO session_turns (session_id, ended_at, last_reply) VALUES (?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET ended_at = excluded.ended_at, last_reply = excluded.last_reply`,
      )
      .run(sessionId, endedAt, lastReply);
  }

  get(sessionId: string): TurnEnd | null {
    const row = this.db.prepare('SELECT ended_at AS endedAt, last_reply AS lastReply FROM session_turns WHERE session_id = ?').get(sessionId) as
      | TurnEnd
      | undefined;
    return row ?? null;
  }
}

// Claude Code `Stop.last_assistant_message` (009 hook payload). Anything else is null.
export function claudeLastReply(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  return typeof payload.last_assistant_message === 'string' ? payload.last_assistant_message : null;
}

// omp `agent_end.messages`: the text of the last assistant message. Content is a string or a list of text parts.
export function ompLastReply(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.messages)) return null;
  for (let i = payload.messages.length - 1; i >= 0; i -= 1) {
    const message: unknown = payload.messages[i];
    if (!isRecord(message) || message.role !== 'assistant') continue;
    return textOf(message.content);
  }
  return null;
}

function textOf(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  const parts = content.filter((p): p is { type: 'text'; text: string } => isRecord(p) && p.type === 'text' && typeof p.text === 'string');
  return parts.length === 0 ? null : parts.map((p) => p.text).join('');
}

