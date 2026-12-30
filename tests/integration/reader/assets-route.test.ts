import { linkSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '@/lib/logger';
import { readScriptAsset, scriptDir } from '@/lib/study-script-service';
import { JPEG, PNG, SVG, WEBP } from '@/tests/helpers/channel-fixture';
import { cleanupTempEnv, makeTempEnv, seedZetelWithFile, type SeededZetel, type TempEnv } from '@/tests/helpers/temp-env';

const state = vi.hoisted(() => ({ env: null as TempEnv | null, settings: new Map<string, string>() }));

vi.mock('@/lib/db', () => ({ getDb: () => state.env!.db }));
vi.mock('@/lib/settings', () => ({
  getSetting: vi.fn((key: string) => state.settings.get(key) ?? null),
  setSetting: vi.fn(),
  deleteSetting: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { GET } = await import('@/app/api/zetels/[id]/reader/[fileId]/assets/[...path]/route');

const SCENE = '<!DOCTYPE html><p>cena</p>';
const MB = 1024 * 1024;

describe('cenas e imagens do roteiro', () => {
  let env: TempEnv;
  let seeded: SeededZetel;
  let dir: string;

  beforeEach(() => {
    env = state.env = makeTempEnv();
    state.settings.clear();
    state.settings.set('vault_path', env.vaultPath);
    vi.clearAllMocks();
    seeded = seedZetelWithFile(env.db, env.vaultPath, { filename: 'Termo Segredo.md', content: '# Um\n' });
    dir = scriptDir(env.vaultPath, seeded.slug, 'Termo Segredo.md');
    mkdirSync(join(dir, 'cenas'), { recursive: true });
    mkdirSync(join(dir, 'imagens'));
    put('roteiro.json', '{}');
    put('cenas/v01.html', SCENE);
    put('imagens/v02.png', PNG);
  });
  afterEach(() => {
    cleanupTempEnv(env);
    state.env = null;
  });

  const put = (path: string, data: string | Buffer) => writeFileSync(join(dir, path), data);
  const get = (path: string, id = seeded.zetelId, fileId = seeded.fileId) =>
    GET(new Request('http://localhost/'), { params: Promise.resolve({ id, fileId, path: path.split('/') }) });
  const status = async (path: string) => (await get(path)).status;

  it('cena sai isolada: sandbox na CSP, sem a origem do app e sem rede', async () => {
    const res = await get('cenas/v01.html');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(SCENE);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toMatch(/; sandbox allow-scripts$/);
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/allow-same-origin|connect-src/);
  });

  it('imagem sai com o tipo dos bytes, que precisa ser o da extensão', async () => {
    put('imagens/a.jpg', JPEG);
    put('imagens/b.webp', WEBP);
    for (const [path, type] of [['v02.png', 'image/png'], ['a.jpg', 'image/jpeg'], ['b.webp', 'image/webp']]) {
      const res = await get(`imagens/${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe(type);
    }
    put('imagens/troca.png', JPEG);
    put('imagens/pagina.png', SCENE);
    put('imagens/vetor.png', SVG);
    for (const name of ['troca', 'pagina', 'vetor']) expect(await status(`imagens/${name}.png`)).toBe(404);
  });

  it('404 para o roteiro, saídas da pasta e formatos fora da lista', async () => {
    put('imagens/a.svg', SVG);
    put('imagens/a.html', SCENE);
    put('cenas/a.png', PNG);
    put('solta.html', SCENE);
    for (const path of [
      'roteiro.json', '../roteiro.json', 'cenas/../roteiro.json', 'cenas/../cenas/v01.html', './cenas/v01.html',
      'cenas//v01.html', 'cenas/v01.html/', 'cenas\\v01.html', 'cenas/v01.html\0.png', 'cenas/v01.html\n', 'Cenas/v01.html',
      'imagens/a.svg', 'imagens/a.html', 'cenas/a.png', 'solta.html', 'cenas', 'cenas/falta.html', '',
    ]) expect([path, await status(path)]).toEqual([path, 404]);
  });

  it('recusa link simbólico em qualquer nível, hard link e diretório', async () => {
    const outside = join(env.vaultPath, 'fora');
    mkdirSync(outside);
    writeFileSync(join(outside, 'v01.html'), SCENE);
    symlinkSync(join(outside, 'v01.html'), join(dir, 'cenas', 'link.html'));
    linkSync(join(outside, 'v01.html'), join(dir, 'cenas', 'duro.html'));
    mkdirSync(join(dir, 'cenas', 'pasta.html'));
    for (const name of ['link', 'duro', 'pasta']) expect(await status(`cenas/${name}.html`)).toBe(404);

    const roteiros = join(dir, '..');
    for (const level of [join(dir, 'cenas'), dir, roteiros, join(roteiros, '..')]) {
      const moved = join(env.vaultPath, 'movido');
      renameSync(level, moved);
      symlinkSync(moved, level);
      expect(await status('cenas/v01.html')).toBe(404);
      rmSync(level);
      renameSync(moved, level);
      expect(await status('cenas/v01.html')).toBe(200);
    }
  });

  it('aceita até 10 MB e recusa acima', () => {
    const read = () => readScriptAsset(env.vaultPath, seeded.slug, 'Termo Segredo.md', 'cenas/v01.html');
    put('cenas/v01.html', Buffer.alloc(10 * MB, 32));
    expect(read()).toHaveLength(10 * MB);
    put('cenas/v01.html', Buffer.alloc(10 * MB + 1, 32));
    expect(read()).toBeNull();
  });

  it('mesmo 404 para outro Zetel, arquivo inexistente e lixeira; log só com ids', async () => {
    const other = seedZetelWithFile(env.db, env.vaultPath, { displayName: 'Outro' });
    const responses = [
      await get('cenas/v01.html', other.zetelId),
      await get('cenas/v01.html', seeded.zetelId, 'nao-existe'),
      await get('cenas/falta.html'),
    ];
    env.db.prepare('UPDATE zetels SET trashed_at = ? WHERE id = ?').run('2026-01-01', seeded.zetelId);
    responses.push(await get('cenas/v01.html'));
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(new Set(await Promise.all(responses.map((r) => r.text()))).size).toBe(1);
    const logged = JSON.stringify([logger.info, logger.warn, logger.error].flatMap((fn) => vi.mocked(fn).mock.calls));
    expect(logged).toContain(seeded.fileId);
    expect(logged).not.toMatch(/Segredo|segredo|cenas|falta|roteiros/);
  });
});
