import type Database from 'better-sqlite3';
import { mergeReadRanges, type ReadRanges } from './reader-core';

export { coverage, mergeReadRanges, type ReadRanges } from './reader-core';

/** Onde o leitor parou em cada material (SPEC-023). */

export interface ReadingProgress {
  unit: string;
  word: number;
  read: ReadRanges;
  recap: { text: string; unit: string; word: number } | null;
}

interface ProgressRow {
  unit: string;
  word: number;
  read: string;
  recap: string | null;
  recap_unit: string | null;
  recap_word: number | null;
}

export function getProgress(db: Database.Database, fileId: string): ReadingProgress | null {
  const row = db.prepare('SELECT * FROM reading_progress WHERE file_id = ?').get(fileId) as ProgressRow | undefined;
  if (!row) return null;
  return {
    unit: row.unit,
    word: row.word,
    read: JSON.parse(row.read) as ReadRanges,
    recap: row.recap === null ? null : { text: row.recap, unit: row.recap_unit!, word: row.recap_word! },
  };
}

/** Guarda a posição e soma os trechos aos já lidos; o resumo do Retomar fica como está. */
export function saveProgress(
  db: Database.Database,
  fileId: string,
  p: { unit: string; word: number; read: ReadRanges },
): void {
  // immediate: a leitura e a soma ficam na mesma trava de escrita.
  db.transaction(() => {
    const read = mergeReadRanges(getProgress(db, fileId)?.read ?? {}, p.read);
    db.prepare(
      `INSERT INTO reading_progress (file_id, unit, word, read, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (file_id) DO UPDATE
         SET unit = excluded.unit, word = excluded.word, read = excluded.read, updated_at = excluded.updated_at`,
    ).run(fileId, p.unit, p.word, JSON.stringify(read), new Date().toISOString());
  }).immediate();
}
