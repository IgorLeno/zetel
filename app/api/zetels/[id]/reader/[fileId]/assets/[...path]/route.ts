import { NextResponse } from 'next/server';
import { artifactHtmlResponseHeaders } from '@/lib/artifact-html-headers';
import { logger } from '@/lib/logger';
import { fileResponse, openReader, readerNotFound, type ImageKind } from '@/lib/reader-http';
import { readScriptAsset } from '@/lib/study-script-service';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; fileId: string; path: string[] }> };

/** GET /api/zetels/[id]/reader/[fileId]/assets/[...path] — cena ou imagem do roteiro; o resto é 404. */
export async function GET(_request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { vaultPath, zetelId, slug, fileId, filename } = reader;
  const asset = (await ctx.params).path.join('/');

  const bytes = readScriptAsset(vaultPath, slug, filename, asset);
  const extension = asset.slice(asset.lastIndexOf('.') + 1);
  const response = bytes && (extension === 'html' ? sceneResponse(bytes) : fileResponse(bytes, [extension as ImageKind]));
  if (response) return response;
  logger.warn('reader asset refused', { zetelId, fileId });
  return readerNotFound();
}

function sceneResponse(bytes: Buffer): NextResponse {
  const headers = artifactHtmlResponseHeaders();
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      ...headers,
      'Cache-Control': 'no-store',
      // Aberta direto no navegador, fora do iframe, a cena também não ganha a origem do app.
      'Content-Security-Policy': `${headers['Content-Security-Policy']}; sandbox allow-scripts`,
    },
  });
}
