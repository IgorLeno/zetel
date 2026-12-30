import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { isPdfFilename } from '@/lib/pdf-service';
import type { ClientCue, ClientScript } from '@/lib/reader-cues';
import { openReader, readerNotFound } from '@/lib/reader-http';
import { loadReaderSource, type ReaderSource } from '@/lib/reader-source';
import { getProgress, listAnswers } from '@/lib/study-progress-service';
import type { Anchor, ResolvedCue } from '@/lib/study-script';
import { loadScript } from '@/lib/study-script-service';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; fileId: string }> };

/**
 * Item sem gabarito e com o lugar já resolvido. Montado campo a campo: um campo
 * novo no formato só chega ao navegador se for acrescentado aqui.
 */
function clientCue({ cue, from, to }: ResolvedCue): ClientCue {
  const at: Anchor = cue.type === 'visual' ? cue.start : cue.at;
  const end = cue.type === 'visual' ? cue.end : undefined;
  const place = {
    unit: from.unit,
    quote: at.quote,
    occurrence: at.occurrence,
    endUnit: to?.unit ?? null,
    endQuote: end?.quote ?? null,
    endOccurrence: end?.occurrence,
  };
  if (cue.type === 'visual') {
    const { id, type, start, kind, asset, alt, purpose, credit } = cue;
    return { id, type, start, end, kind, asset, alt, purpose, credit, ...place };
  }
  const { id, level, concept } = cue;
  if (cue.type === 'definition') return { id, type: cue.type, at, level, concept, ...place };
  return { id, type: cue.type, at, level, concept, prompt: cue.prompt, retry_prompt: cue.retry_prompt, ...place };
}

function clientScript(
  loaded: ReturnType<typeof loadScript>,
  { contentHash, units }: ReaderSource,
): ClientScript {
  if (loaded.status === 'none') return { status: loaded.status };
  if (loaded.status === 'invalid') return { status: loaded.status, errorCount: loaded.errors.length };
  const { script, resolved } = loaded;
  const order = new Map(units.map(({ unit }, i) => [unit, i]));
  // A tela não recebe os offsets: sem isto, não saberia qual visual de uma página anterior é o último.
  const visuals = resolved.cues
    .filter(({ cue }) => cue.type === 'visual')
    .sort((a, b) => order.get(a.from.unit)! - order.get(b.from.unit)! || a.from.start - b.from.start);
  const interruptions = resolved.cues.filter(({ cue }) => cue.type !== 'visual');
  return {
    status: loaded.status,
    revision: script.revision,
    concepts: script.concepts,
    cues: [...visuals, ...interruptions].map(clientCue),
    lostCount: resolved.lost.length,
    sourceChanged: script.source.content_hash !== contentHash,
  };
}

/** GET /api/zetels/[id]/reader/[fileId] — material em unidades de leitura. */
export async function GET(_request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { db, vaultPath, zetelId, slug, fileId } = reader;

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
  const script = clientScript(loadScript(vaultPath, slug, result.source), result.source);
  logger.info('reader source served', { zetelId, fileId, units: units.length, script: script.status });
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
    script,
    progress: getProgress(db, fileId),
    answers: listAnswers(db, fileId),
  });
}
