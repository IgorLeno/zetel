import type Database from 'better-sqlite3';
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { isPdfFilename } from '@/lib/pdf-service';
import { openReader, readerNotFound } from '@/lib/reader-http';
import { saveProgress, type ReadRanges } from '@/lib/study-progress-service';

export const runtime = 'nodejs';

const MAX_RANGES = 200;

type Ctx = { params: Promise<{ id: string; fileId: string }> };

/** `null` se o arquivo saiu do Zetel. Consulta só o banco: grava a cada poucos segundos de leitura. */
function unitChecker(db: Database.Database, zetelId: string, fileId: string): ((unit: string) => boolean) | null {
  const file = db
    .prepare('SELECT filename, page_count FROM zetel_files WHERE id = ? AND zetel_id = ?')
    .get(fileId, zetelId) as { filename: string; page_count: number | null } | undefined;
  if (!file) return null;
  if (isPdfFilename(file.filename)) {
    return (unit) => /^p[1-9]\d*$/.test(unit) && Number(unit.slice(1)) <= (file.page_count ?? 0);
  }
  // shortcut: aceita seção de outro Markdown do mesmo Zetel, pois zetel_pages não guarda o arquivo; conferir se ganhar file_id
  const page = db.prepare('SELECT 1 FROM zetel_pages WHERE zetel_id = ? AND anchor = ?');
  return (unit) => page.get(zetelId, unit) !== undefined;
}

function parseBody(
  body: unknown,
  unitExists: (unit: string) => boolean,
): { unit: string; word: number; read: ReadRanges } | null {
  if (typeof body !== 'object' || body === null) return null;
  const { unit, word, read } = body as Record<string, unknown>;
  if (typeof unit !== 'string' || !unitExists(unit)) return null;
  if (!Number.isSafeInteger(word) || (word as number) < 0) return null;
  if (typeof read !== 'object' || read === null || Array.isArray(read)) return null;
  const lists = Object.values(read);
  if (!lists.every(Array.isArray)) return null;
  const ranges = lists.flat(1) as unknown[];
  if (ranges.length > MAX_RANGES || !ranges.every(isRange)) return null;
  const units = Object.keys(read);
  if (units.length > MAX_RANGES || !units.every(unitExists)) return null;
  return { unit, word: word as number, read: read as ReadRanges };
}

function isRange(range: unknown): boolean {
  if (!Array.isArray(range) || range.length !== 2) return false;
  const [start, end] = range as unknown[];
  return typeof start === 'number' && typeof end === 'number' && start >= 0 && start <= end && end <= 1;
}

/** PATCH /api/zetels/[id]/reader/[fileId]/progress — `{ unit, word, read }`; `read` só traz trechos novos. */
export async function PATCH(request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { db, zetelId, fileId } = reader;

  const body: unknown = await request.json().catch(() => null);
  // Daqui em diante é síncrono: o arquivo conferido não some antes da gravação.
  const unitExists = unitChecker(db, zetelId, fileId);
  if (!unitExists) return readerNotFound();
  const progress = parseBody(body, unitExists);
  if (!progress) return NextResponse.json({ error: 'Posição inválida.' }, { status: 400 });

  saveProgress(db, fileId, progress);
  logger.debug('reading progress saved', { zetelId, fileId, units: Object.keys(progress.read).length });
  return new NextResponse(null, { status: 204 });
}
