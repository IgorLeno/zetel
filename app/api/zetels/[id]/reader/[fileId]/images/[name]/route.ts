import { realpathSync } from 'node:fs';
import { basename, join } from 'node:path';
import { NextResponse } from 'next/server';
import { readBounded } from '@/lib/channel-inbox';
import { logger } from '@/lib/logger';
import { fileResponse, openReader, readerNotFound } from '@/lib/reader-http';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; fileId: string; name: string }> };

const MAX_BYTES = 50 * 1024 * 1024;

/**
 * GET /api/zetels/[id]/reader/[fileId]/images/[name] — imagem do Markdown.
 * Só arquivo regular direto em `zetels/<slug>/images/`; o resto é 404.
 */
export async function GET(_request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { vaultPath, zetelId, slug, fileId } = reader;
  const { name } = await ctx.params;
  if (!name || name !== basename(name)) return readerNotFound();

  let bytes: Buffer;
  try {
    const dir = join(realpathSync(vaultPath), 'zetels', slug, 'images');
    // Caminho real diferente do esperado = symlink em alguma pasta abaixo do vault.
    if (realpathSync(dir) !== dir) return readerNotFound();
    bytes = readBounded(join(dir, name), MAX_BYTES);
  } catch (err) {
    // Regra #6: o erro de fs traz o caminho — só o código vai ao log.
    logger.warn('reader image refused', {
      zetelId,
      fileId,
      code: (err as NodeJS.ErrnoException).code ?? 'rejected',
    });
    return readerNotFound();
  }
  return fileResponse(bytes, ['png', 'jpg', 'webp', 'gif']) ?? readerNotFound();
}
