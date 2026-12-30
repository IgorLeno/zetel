import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { isPdfFilename } from '@/lib/pdf-service';
import { openReader, readerNotFound } from '@/lib/reader-http';
import { loadReaderSource } from '@/lib/reader-source';
import { getProgress } from '@/lib/study-progress-service';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; fileId: string }> };

/** GET /api/zetels/[id]/reader/[fileId] — material em unidades de leitura. */
export async function GET(_request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { db, vaultPath, zetelId, fileId } = reader;

  const result = await loadReaderSource(db, vaultPath, zetelId, fileId);
  if (!result) return readerNotFound();

  if ('failure' in result) {
    const file = db
      .prepare('SELECT filename, page_count FROM zetel_files WHERE id = ?')
      .get(fileId) as { filename: string; page_count: number | null } | undefined;
    if (!file) return readerNotFound();
    logger.info('reader source unavailable', { zetelId, fileId, status: result.failure });
    return NextResponse.json(
      {
        failure: result.failure,
        file: {
          id: fileId,
          filename: file.filename,
          kind: isPdfFilename(file.filename) ? 'pdf' : 'markdown',
          pageCount: file.page_count,
        },
        // PDF sem texto abre mesmo assim, página a página.
        progress: getProgress(db, fileId),
      },
      { status: 409 },
    );
  }

  const { filename, kind, contentHash, units } = result.source;
  logger.info('reader source served', { zetelId, fileId, units: units.length });
  return NextResponse.json({
    file: { id: fileId, filename, kind, contentHash },
    // contentText fica no servidor (regra 3): o cliente não o devolve como verdade.
    units: units.map(({ unit, label, pageIndex, pageNumber, html }) => ({
      unit,
      label,
      pageIndex,
      pageNumber,
      html,
    })),
    progress: getProgress(db, fileId),
  });
}
