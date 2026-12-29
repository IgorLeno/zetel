import type Database from 'better-sqlite3';
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { resolveArquivo } from './focus';
import {
  listPages,
  makeAnchorFactory,
  parseMarkdownForSegmentation,
  segmentFile,
  sha256,
  type SegmentedPage,
} from './ingestao-service';
import { logger } from './logger';
import { isPdfFilename, type ExtractionStatus } from './pdf-service';
import { DEFAULT_MAX_WORDS, pageNodesToHtml } from './render-service';
import { getSetting } from './settings';
import { slugify } from './zetel-service';

/**
 * Texto de um material para o leitor (SPEC-023): páginas do PDF ou seções do
 * Markdown. Só devolve unidades iguais às gravadas por "Processar", porque o
 * roteiro e o progresso se prendem a `unit` e ao hash do arquivo.
 */

export interface ReaderUnit {
  /** `p<número>` no PDF; `anchor` de `zetel_pages` no Markdown. */
  unit: string;
  label: string;
  contentText: string;
  pageIndex: number | null;
  pageNumber: number | null;
  /** Só no Markdown: HTML sanitizado, inserido na página do app. */
  html?: string;
}

export interface ReaderSource {
  fileId: string;
  filename: string;
  kind: 'pdf' | 'markdown';
  contentHash: string;
  units: ReaderUnit[];
}

export type ReaderSourceFailure = 'needs_processing' | 'no_text' | 'missing_file';

interface FileRow {
  id: string;
  filename: string;
  content_hash: string | null;
  size_bytes: number | null;
  extraction_status: ExtractionStatus | null;
}

/** Bytes de uma fonte em `arquivos/`; `null` se ausente ou fora da pasta. */
async function readSource(vaultPath: string, slug: string, file: FileRow): Promise<Buffer | null> {
  const resolved = resolveArquivo(vaultPath, slug, file.filename);
  if (!resolved) return null;
  try {
    return await readFile(resolved.path);
  } catch (err) {
    // Regra #6: o erro de fs traz o caminho — só o código vai ao log.
    logger.warn('reader source read failed', {
      fileId: file.id,
      code: (err as NodeJS.ErrnoException).code ?? 'unknown',
    });
    return null;
  }
}

function pdfUnits(db: Database.Database, fileId: string): ReaderUnit[] {
  const rows = db
    .prepare('SELECT page_number, content_text FROM pdf_pages WHERE file_id = ? ORDER BY page_number ASC')
    .all(fileId) as { page_number: number; content_text: string }[];
  return rows.map((row) => ({
    unit: `p${row.page_number}`,
    label: `Página ${row.page_number}`,
    contentText: row.content_text,
    pageIndex: null,
    pageNumber: row.page_number,
  }));
}

/**
 * Seções de um Markdown. Os anchors dependem dos arquivos anteriores, então
 * segmenta na ordem do Zetel, como `renderZetel`, até chegar ao pedido.
 * `null` quando o resultado não coincide com o banco.
 */
async function markdownUnits(
  db: Database.Database,
  vaultPath: string,
  zetelId: string,
  slug: string,
  fileId: string,
  content: Buffer,
): Promise<ReaderUnit[] | null> {
  const files = (
    db
      .prepare('SELECT * FROM zetel_files WHERE zetel_id = ? ORDER BY order_index ASC')
      .all(zetelId) as FileRow[]
  ).filter((row) => !isPdfFilename(row.filename));
  const dbPages = listPages(db, zetelId);

  const maxWords = Number(getSetting('max_words_per_page')) || DEFAULT_MAX_WORDS;
  const anchorOf = makeAnchorFactory(new Set<string>());
  let start = 0;
  let pages: SegmentedPage[] = [];
  for (const file of files) {
    const bytes = file.id === fileId ? content : await readSource(vaultPath, slug, file);
    if (!bytes) return null;
    start += pages.length;
    const stem = slugify(basename(file.filename, extname(file.filename)));
    pages = segmentFile(parseMarkdownForSegmentation(bytes.toString('utf8')), stem, maxWords, start, anchorOf);
    if (file.id === fileId) break;
  }

  const matches = pages.every((page, i) => {
    const saved = dbPages[start + i];
    return saved?.anchor === page.anchor && saved.contentHash === sha256(page.contentText);
  });
  if (!matches) return null;

  const imageMap = JSON.parse(getSetting(`image_map_${zetelId}`) ?? '{}') as Record<string, string>;
  // O nome vira segmento de URL da rota: `#`, `?` e `%` precisam de escape.
  const encodedMap = Object.fromEntries(
    Object.entries(imageMap).map(([url, target]) => [
      url,
      target.startsWith('images/') ? `images/${encodeURIComponent(target.slice('images/'.length))}` : target,
    ]),
  );
  const imageBase = `/api/zetels/${zetelId}/reader/${fileId}/images/`;

  const units: ReaderUnit[] = [];
  for (const [i, page] of pages.entries()) {
    units.push({
      unit: page.anchor,
      label: page.heading,
      contentText: page.contentText,
      pageIndex: start + i,
      pageNumber: null,
      // isCover: o leitor não usa os cartões de H2 do Documento Técnico.
      html: await pageNodesToHtml(page.nodes, encodedMap, true, imageBase),
    });
  }
  return units;
}

/** `null` = arquivo de outro Zetel, inexistente ou em Zetel na lixeira. */
export async function loadReaderSource(
  db: Database.Database,
  vaultPath: string,
  zetelId: string,
  fileId: string,
): Promise<{ source: ReaderSource } | { failure: ReaderSourceFailure } | null> {
  const file = db
    .prepare(
      `SELECT f.*, z.slug
         FROM zetel_files f
         JOIN zetels z ON z.id = f.zetel_id
        WHERE f.id = ? AND f.zetel_id = ? AND z.trashed_at IS NULL`,
    )
    .get(fileId, zetelId) as (FileRow & { slug: string }) | undefined;
  if (!file) return null;

  const resolved = resolveArquivo(vaultPath, file.slug, file.filename);
  if (!resolved) return { failure: 'missing_file' };
  // Tamanho antes da leitura: arquivo trocado por um enorme não vai à memória.
  if (file.content_hash === null || resolved.sizeBytes !== file.size_bytes) {
    return { failure: 'needs_processing' };
  }
  const bytes = await readSource(vaultPath, file.slug, file);
  if (!bytes) return { failure: 'missing_file' };
  if (sha256(bytes) !== file.content_hash) return { failure: 'needs_processing' };

  const isPdf = isPdfFilename(file.filename);
  if (isPdf && file.extraction_status === 'no_text') return { failure: 'no_text' };
  if (isPdf && file.extraction_status !== 'ok') return { failure: 'needs_processing' };

  const units = isPdf
    ? pdfUnits(db, fileId)
    : await markdownUnits(db, vaultPath, zetelId, file.slug, fileId, bytes);
  if (!units) return { failure: 'needs_processing' };
  if (units.length === 0) return { failure: 'no_text' };

  return {
    source: {
      fileId,
      filename: file.filename,
      kind: isPdf ? 'pdf' : 'markdown',
      contentHash: file.content_hash,
      units,
    },
  };
}
