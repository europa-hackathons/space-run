import { PILOTS, type PilotId } from './profile';

/**
 * The score to beat: the best score on this device today, and who set it.
 * It is shared by every player (a "New player" reset does not clear it) and starts fresh each day.
 */
export interface DayRecord {
  score: number;
  pilot: PilotId | null;
  /** Local calendar day the record was set, as YYYY-MM-DD. */
  day: string;
}

export function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function emptyRecord(today: string): DayRecord {
  return { score: 0, pilot: null, day: today };
}

/** Reads a saved record. Anything malformed, or from another day, counts as no record. */
export function parseRecord(raw: string | null, today: string): DayRecord {
  try {
    const data = JSON.parse(raw ?? '') as Partial<DayRecord>;
    if (data.day !== today || !Number.isFinite(data.score) || (data.score as number) <= 0) return emptyRecord(today);
    return {
      score: Math.floor(data.score as number),
      pilot: PILOTS.includes(data.pilot as PilotId) ? (data.pilot as PilotId) : null,
      day: today,
    };
  } catch {
    return emptyRecord(today);
  }
}

/** True when a score takes over as the score to beat. A tie does not. */
export function beats(score: number, record: DayRecord): boolean {
  return score > 0 && score > record.score;
}

/** The record after a round: the new score if it beats the old one, otherwise unchanged. */
export function afterRound(record: DayRecord, score: number, pilot: PilotId | null, today: string): DayRecord {
  const current = record.day === today ? record : emptyRecord(today);
  return beats(score, current) ? { score, pilot, day: today } : current;
}

const KEY = 'space-run-record';

export function loadRecord(now = new Date()): DayRecord {
  try {
    return parseRecord(localStorage.getItem(KEY), dayOf(now));
  } catch {
    return emptyRecord(dayOf(now));
  }
}

export function saveRecord(record: DayRecord): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // Storage can be unavailable; the record then lasts only until the page is closed.
  }
}
