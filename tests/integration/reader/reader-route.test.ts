import { mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addFile, processPdfFiles, processZetel } from '@/lib/ingestao-service';
import { logger } from '@/lib/logger';
import { fileResponse } from '@/lib/reader-http';
import { JPEG, PNG, SVG, WEBP } from '@/tests/helpers/channel-fixture';
import { buildFixturePdf } from '@/tests/helpers/pdf-fixture';
import { cleanupTempEnv, makeTempEnv, seedZetelWithFile, type SeededZetel, type TempEnv } from '@/tests/helpers/temp-env';

const state = vi.hoisted(() => ({ env: null as TempEnv | null, settings: new Map<string, string>() }));

vi.mock('@/lib/db', () => ({ getDb: () => state.env!.db }));
vi.mock('@/lib/settings', () => ({
  getSetting: vi.fn((key: string) => state.settings.get(key) ?? null),
  setSetting: vi.fn((key: string, value: string) => state.settings.set(key, value)),
  deleteSetting: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { GET } = await import('@/app/api/zetels/[id]/reader/[fileId]/route');
const { GET: GET_IMAGE } = await import('@/app/api/zetels/[id]/reader/[fileId]/images/[name]/route');

const request = new Request('http://localhost/');
const get = (id: string, fileId: string) => GET(request, { params: Promise.resolve({ id, fileId }) });
const getImage = (id: string, fileId: string, name: string) =>
  GET_IMAGE(request, { params: Promise.resolve({ id, fileId, name }) });

const GIF = Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1');

describe('rotas do leitor', () => {
  let seeded: SeededZetel;
  let zetelDir: string;

  beforeEach(() => {
    state.env = makeTempEnv();
    state.settings.clear();
    state.settings.set('vault_path', state.env.vaultPath);
    vi.clearAllMocks();
    seeded = seedZetelWithFile(state.env.db, state.env.vaultPath, {
      filename: 'segredo.md',
      content: '# Um\n\nTexto um.\n\n# Dois\n\nTexto dois.\n',
    });
    zetelDir = join(state.env.vaultPath, 'zetels', seeded.slug);
    processZetel(state.env.db, state.env.vaultPath, seeded.zetelId);
  });
  afterEach(() => {
    cleanupTempEnv(state.env!);
    state.env = null;
  });

  const trash = (id: string) =>
    state.env!.db.prepare('UPDATE zetels SET trashed_at = ? WHERE id = ?').run(new Date().toISOString(), id);

  it('responde arquivo e unidades, sem contentText', async () => {
    const res = await get(seeded.zetelId, seeded.fileId);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.file).toEqual({
      id: seeded.fileId,
      filename: 'segredo.md',
      kind: 'markdown',
      contentHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(body.units).toHaveLength(2);
    expect(body.units[0]).toEqual({
      unit: 'segredo--um',
      label: 'Um',
      pageIndex: 0,
      pageNumber: null,
      html: expect.stringContaining('Texto um.'),
    });
    expect(JSON.stringify(body)).not.toContain('contentText');
  });

  it('mesmo 404 para arquivo de outro Zetel, inexistente e Zetel na lixeira', async () => {
    const other = seedZetelWithFile(state.env!.db, state.env!.vaultPath, { displayName: 'Outro' });
    const responses = [
      await get(other.zetelId, seeded.fileId),
      await get(seeded.zetelId, 'nao-existe'),
      await get('nao-existe', seeded.fileId),
    ];
    trash(seeded.zetelId);
    responses.push(await get(seeded.zetelId, seeded.fileId));
    responses.push(await getImage(seeded.zetelId, seeded.fileId, 'fig.png'));
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404]);
    const bodies = await Promise.all(responses.map((r) => r.text()));
    expect(new Set(bodies).size).toBe(1);
  });

  it('400 sem vault configurado', async () => {
    state.settings.delete('vault_path');
    expect((await get(seeded.zetelId, seeded.fileId)).status).toBe(400);
  });

  it('409 com pageCount quando o PDF não tem texto', async () => {
    const { db, vaultPath } = state.env!;
    const src = join(vaultPath, 'scan.pdf');
    writeFileSync(src, buildFixturePdf({ pages: [[], []] }));
    const { id } = addFile(db, vaultPath, seeded.zetelId, src);
    await processPdfFiles(db, vaultPath, seeded.zetelId);

    const res = await get(seeded.zetelId, id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      failure: 'no_text',
      file: { id, filename: 'scan.pdf', kind: 'pdf', pageCount: 2 },
      progress: null,
    });
  });

  it('logs sem nome de arquivo, conteúdo ou caminho', async () => {
    writeFileSync(join(zetelDir, 'images', 'fig.png'), PNG);
    await get(seeded.zetelId, seeded.fileId);
    await getImage(seeded.zetelId, seeded.fileId, 'fig.png');
    await getImage(seeded.zetelId, seeded.fileId, 'sumiu.png');
    rmSync(join(zetelDir, 'arquivos', 'segredo.md'));
    await get(seeded.zetelId, seeded.fileId);
    const logged = JSON.stringify(
      [logger.info, logger.warn, logger.error].flatMap((fn) => vi.mocked(fn).mock.calls),
    );
    expect(logged).toContain(seeded.fileId);
    expect(logged).not.toMatch(/segredo|Texto|fig\.png|sumiu/);
    expect(logged).not.toContain(state.env!.vaultPath);
  });

  describe('imagens', () => {
    const image = (name: string) => getImage(seeded.zetelId, seeded.fileId, name);
    const put = (name: string, bytes: Buffer) => writeFileSync(join(zetelDir, 'images', name), bytes);

    it('serve pelo tipo dos bytes, com headers defensivos', async () => {
      put('fig.png', PNG);
      put('trocada.png', JPEG);
      put('b.webp', WEBP);
      put('c.gif', GIF);
      const res = await image('fig.png');
      expect(res.status).toBe(200);
      expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
      expect(res.headers.get('content-type')).toBe('image/png');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'");
      expect((await image('trocada.png')).headers.get('content-type')).toBe('image/jpeg');
      expect((await image('b.webp')).headers.get('content-type')).toBe('image/webp');
      expect((await image('c.gif')).headers.get('content-type')).toBe('image/gif');
    });

    it('404 para traversal, subpasta, diretório e nomes inválidos', async () => {
      writeFileSync(join(zetelDir, 'x'), PNG);
      writeFileSync(join(state.env!.vaultPath, 'x'), PNG);
      mkdirSync(join(zetelDir, 'images', 'sub'));
      put('sub/x', PNG);
      for (const name of ['..%2f..%2fx', '../x', '../../../x', '..', '.', '', 'sub', 'sub/x', '/etc/hostname', 'x\0.png', 'nada.png']) {
        expect((await image(name)).status, JSON.stringify(name)).toBe(404);
      }
    });

    it('404 para HTML com extensão .png e para SVG', async () => {
      put('falsa.png', Buffer.from('<html><script>x()</script></html>'));
      put('a.svg', SVG);
      put('b.png', SVG);
      for (const name of ['falsa.png', 'a.svg', 'b.png']) expect((await image(name)).status).toBe(404);
    });

    it('404 para symlink no arquivo, em images/ e na pasta do Zetel', async () => {
      const outside = join(state.env!.vaultPath, 'fora');
      mkdirSync(outside);
      writeFileSync(join(outside, 'fig.png'), PNG);
      put('real.png', PNG);
      symlinkSync(join(outside, 'fig.png'), join(zetelDir, 'images', 'link.png'));
      symlinkSync(join(zetelDir, 'images', 'real.png'), join(zetelDir, 'images', 'interno.png'));
      expect((await image('link.png')).status).toBe(404);
      expect((await image('interno.png')).status).toBe(404);

      renameSync(join(zetelDir, 'images'), join(zetelDir, 'images-real'));
      symlinkSync(outside, join(zetelDir, 'images'));
      expect((await image('fig.png')).status).toBe(404);

      rmSync(join(zetelDir, 'images'));
      renameSync(join(zetelDir, 'images-real'), join(zetelDir, 'images'));
      expect((await image('real.png')).status).toBe(200);
      renameSync(zetelDir, `${zetelDir}-real`);
      symlinkSync(`${zetelDir}-real`, zetelDir);
      expect((await image('real.png')).status).toBe(404);
    });
  });

  it('fileResponse recusa tipo fora da lista permitida', () => {
    expect(fileResponse(GIF, ['png', 'jpg', 'webp'])).toBeNull();
    expect(fileResponse(PNG, ['png'])?.status).toBe(200);
  });
});
