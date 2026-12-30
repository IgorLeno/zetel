import type Database from 'better-sqlite3';
import { mergeReadRanges, type ReadRanges } from './reader-core';

export { coverage, mergeReadRanges, type ReadRanges } from './reader-core';

/** Onde o leitor parou em cada material e o que o Igor respondeu (SPEC-023). */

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

export type AnswerResult = 'acertou' | 'parcial' | 'errou' | 'nao_sei' | 'pulou' | 'visto';

export interface StudyAnswer {
  id: number;
  cueId: string;
  conceptId: string;
  /** 2 é a volta do conceito. */
  attempt: 1 | 2;
  result: AnswerResult;
  answer: string | null;
  comment: string | null;
}

/** Em ordem de gravação: vale a linha mais recente de cada item e tentativa. */
export function listAnswers(db: Database.Database, fileId: string): StudyAnswer[] {
  return db
    .prepare(
      `SELECT id, cue_id AS cueId, concept_id AS conceptId, attempt, result, answer, comment
         FROM study_answers WHERE file_id = ? ORDER BY id`,
    )
    .all(fileId) as StudyAnswer[];
}

export function addAnswer(
  db: Database.Database,
  fileId: string,
  a: Omit<StudyAnswer, 'id'> & { revision: number; mode: 'texto' | 'voz' },
): StudyAnswer {
  const { cueId, conceptId, attempt, result, answer, comment } = a;
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO study_answers
         (file_id, cue_id, revision, concept_id, attempt, mode, result, answer, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(fileId, cueId, a.revision, conceptId, attempt, a.mode, result, answer, comment, new Date().toISOString());
  return { id: Number(lastInsertRowid), cueId, conceptId, attempt, result, answer, comment };
}
