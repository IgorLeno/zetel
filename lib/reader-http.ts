import type Database from 'better-sqlite3';
import { NextResponse } from 'next/server';
import { detectImageType } from './channel-inbox';
import { getDb } from './db';
import { getSetting } from './settings';

/** Peças comuns às rotas de `/api/zetels/[id]/reader/[fileId]` (SPEC-023). */

export type ImageKind = 'png' | 'jpg' | 'webp' | 'gif';

const CONTENT_TYPES: Record<ImageKind, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** Mesmo corpo para tudo que não existe ou não é deste Zetel. */
export function readerNotFound(): NextResponse {
  return NextResponse.json({ error: 'Arquivo não encontrado neste Zetel.' }, { status: 404 });
}

/** Confere vault, posse do arquivo e lixeira; devolve a resposta de erro pronta. */
export async function openReader(ctx: {
  params: Promise<{ id: string; fileId: string }>;
}): Promise<
  | { db: Database.Database; vaultPath: string; zetelId: string; slug: string; fileId: string; filename: string }
  | NextResponse
> {
  const { id, fileId } = await ctx.params;
  const vaultPath = getSetting('vault_path');
  if (!vaultPath) return NextResponse.json({ error: 'Vault não configurado.' }, { status: 400 });

  const db = getDb();
  const row = db
    .prepare(
      `SELECT z.slug, f.filename
         FROM zetel_files f
         JOIN zetels z ON z.id = f.zetel_id
        WHERE f.id = ? AND f.zetel_id = ? AND z.trashed_at IS NULL`,
    )
    .get(fileId, id) as { slug: string; filename: string } | undefined;
  if (!row) return readerNotFound();
  return { db, vaultPath, zetelId: id, slug: row.slug, fileId, filename: row.filename };
}

/** Imagem com o tipo decidido pelos bytes; `null` se não for um dos permitidos. */
export function fileResponse(bytes: Buffer, allowed: readonly ImageKind[]): NextResponse | null {
  const isGif = /^GIF8[79]a/.test(bytes.toString('latin1', 0, 6));
  const kind = isGif ? 'gif' : detectImageType(bytes);
  if (!kind || !allowed.includes(kind)) return null;
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': CONTENT_TYPES[kind],
      'Content-Length': String(bytes.length),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // Aberto direto no navegador, o arquivo não ganha a origem do app.
      'Content-Security-Policy': "sandbox; default-src 'none'",
    },
  });
}
