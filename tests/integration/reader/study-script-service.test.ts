import { execFile } from 'node:child_process';
import { linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { processZetel } from '@/lib/ingestao-service';
import { logger } from '@/lib/logger';
import { loadReaderSource, type ReaderSource } from '@/lib/reader-source';
import { loadScript, scriptDir } from '@/lib/study-script-service';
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

describe('roteiro do vault', () => {
  let env: TempEnv;
  let seeded: SeededZetel;
  let source: ReaderSource;
  let dir: string;

  beforeEach(async () => {
    env = state.env = makeTempEnv();
    state.settings.clear();
    state.settings.set('vault_path', env.vaultPath);
    vi.clearAllMocks();
    seeded = seedZetelWithFile(env.db, env.vaultPath, {
      filename: 'Física Térmica.md',
      content: '# Um\n\nA energia **interna** sobe.\n\n# Dois\n\nO calor flui sempre\ndo quente para o frio.\n',
    });
    processZetel(env.db, env.vaultPath, seeded.zetelId);
    const result = await loadReaderSource(env.db, env.vaultPath, seeded.zetelId, seeded.fileId);
    if (!result || !('source' in result)) throw new Error('sem fonte');
    source = result.source;
    dir = scriptDir(env.vaultPath, seeded.slug, source.filename);
  });
  afterEach(() => {
    cleanupTempEnv(env);
    state.env = null;
  });

  const example = () => ({
    schema: 'zetel.roteiro/1',
    revision: 7,
    source: { file: source.filename, content_hash: source.contentHash },
    concepts: [{ id: 'calor', name: 'Calor', aliases: ['Q'], definitions: [{ origin: 'ia', short: 'Energia em trânsito.' }] }],
    cues: [
      {
        id: 'v01',
        type: 'visual',
        start: { anchor: source.units[0].unit, quote: 'energia interna' },
        end: { anchor: source.units[1].unit, quote: 'O calor flui' },
        kind: 'scene',
        asset: 'cenas/v01.html',
        alt: 'Partículas',
        purpose: 'Mostrar o fluxo',
      },
      {
        id: 'q01',
        type: 'question',
        at: { anchor: source.units[1].unit, quote: 'sempre do quente para o frio', occurrence: 1 },
        level: 'essencial',
        concept: 'calor',
        prompt: 'Para onde flui o calor?',
        expected: ['GABARITO-ESPERADO'],
        reference_answer: 'GABARITO-REFERENCIA',
        gabarito: 'GABARITO-EXTRA',
      },
    ],
  });
  const write = (script: unknown = example()) => {
    mkdirSync(join(dir, 'cenas'), { recursive: true });
    writeFileSync(join(dir, 'cenas', 'v01.html'), '<p>cena</p>');
    writeFileSync(join(dir, 'roteiro.json'), typeof script === 'string' ? script : JSON.stringify(script));
  };
  const load = () => loadScript(env.vaultPath, seeded.slug, source);
  const get = async () => {
    const res = await GET(new Request('http://localhost/'), {
      params: Promise.resolve({ id: seeded.zetelId, fileId: seeded.fileId }),
    });
    expect(res.status).toBe(200);
    return res.json();
  };

  it('usa a pasta com o slug do nome sem extensão', () => {
    expect(dir).toBe(join(env.vaultPath, 'zetels', seeded.slug, 'roteiros', 'fisica-termica'));
    expect(scriptDir('/v', 's', '../../Fora.pdf')).toBe('/v/zetels/s/roteiros/fora');
  });

  it('sem pasta ou sem roteiro.json: none', () => {
    expect(load()).toEqual({ status: 'none' });
    mkdirSync(dir, { recursive: true });
    expect(load()).toEqual({ status: 'none' });
  });

  it('carrega um roteiro válido', () => {
    write();
    expect(load()).toMatchObject({ status: 'ok', script: { revision: 7 }, resolved: { lost: [], errors: [], warnings: [] } });
  });

  it.each([
    ['JSON quebrado', '{"schema":'],
    ['aninhamento extremo', '['.repeat(500_000)],
    ['acima de 2 MB', ' '.repeat(2 * 1024 * 1024 + 1)],
    ['tipo errado', '[]'],
  ])('%s é inválido, sem lançar', (_name, content) => {
    write(content);
    expect(load()).toEqual({ status: 'invalid', errors: [expect.any(String)] });
  });

  it('centenas de milhares de erros: inválido, sem lançar, e a lista para em 100', () => {
    const definitions = Array(2000).fill(0);
    const concepts = Array.from({ length: 200 }, (_, i) => ({ id: `c${i}`, name: 'n', aliases: [], definitions }));
    write(JSON.stringify({ ...example(), concepts }));
    const loaded = load();
    expect(loaded.status === 'invalid' && loaded.errors.length).toBe(100);
  });

  it('UTF-8 inválido é recusado', () => {
    write();
    writeFileSync(join(dir, 'roteiro.json'), Buffer.from([0x22, 0xff, 0x22]));
    expect(load()).toMatchObject({ status: 'invalid' });
  });

  it('asset ausente ou que não é arquivo regular é erro com o id do item', () => {
    write();
    const scene = join(dir, 'cenas', 'v01.html');
    rmSync(scene);
    const invalid = { status: 'invalid', errors: [expect.stringMatching(/^v01: /)] };
    expect(load()).toEqual(invalid);
    mkdirSync(scene);
    expect(load()).toEqual(invalid);
  });

  it('recusa link simbólico na cena, em cenas/, no JSON e na pasta do roteiro', () => {
    const outside = join(env.vaultPath, 'fora');
    const scene = join(dir, 'cenas', 'v01.html');
    write();
    renameSync(join(dir, 'cenas'), outside);
    symlinkSync(outside, join(dir, 'cenas'));
    expect(load()).toMatchObject({ status: 'invalid' });

    rmSync(join(dir, 'cenas'));
    mkdirSync(join(dir, 'cenas'));
    symlinkSync(join(outside, 'v01.html'), scene);
    expect(load()).toMatchObject({ status: 'invalid' });
    rmSync(scene);
    linkSync(join(outside, 'v01.html'), scene);
    expect(load()).toMatchObject({ status: 'invalid' });

    rmSync(scene);
    write();
    expect(load()).toMatchObject({ status: 'ok' });
    renameSync(join(dir, 'roteiro.json'), join(outside, 'roteiro.json'));
    symlinkSync(join(outside, 'roteiro.json'), join(dir, 'roteiro.json'));
    expect(load()).toMatchObject({ status: 'invalid' });

    rmSync(join(dir, 'roteiro.json'));
    write();
    renameSync(dir, join(env.vaultPath, 'movido'));
    symlinkSync(join(env.vaultPath, 'movido'), dir);
    expect(load()).toMatchObject({ status: 'invalid' });
  });

  it('GET entrega os itens com o lugar resolvido e sem gabarito', async () => {
    write();
    const body = await get();
    expect(body.script).toEqual({
      status: 'ok',
      revision: 7,
      concepts: example().concepts,
      cues: [
        {
          ...example().cues[0],
          unit: source.units[0].unit,
          quote: 'energia interna',
          endUnit: source.units[1].unit,
          endQuote: 'O calor flui',
        },
        {
          id: 'q01',
          type: 'question',
          at: example().cues[1].at,
          level: 'essencial',
          concept: 'calor',
          prompt: 'Para onde flui o calor?',
          unit: source.units[1].unit,
          quote: 'sempre do quente para o frio',
          occurrence: 1,
          endUnit: null,
          endQuote: null,
        },
      ],
      lostCount: 0,
      sourceChanged: false,
    });
    expect(JSON.stringify(body)).not.toMatch(/GABARITO|expected|reference_answer/);
  });

  it('GET usa a unidade onde o trecho foi achado e conta os perdidos', async () => {
    const script = example();
    script.source.content_hash = 'b'.repeat(64);
    script.cues[0].start!.quote = 'trecho que sumiu';
    script.cues[1].at!.anchor = 'anchor-antigo';
    write(script);
    const { script: served } = await get();
    expect(served).toMatchObject({ status: 'ok', lostCount: 1, sourceChanged: true });
    expect(served.cues).toEqual([expect.objectContaining({ id: 'q01', unit: source.units[1].unit })]);
  });

  it('GET entrega os visuais na ordem de leitura, antes das interrupções', async () => {
    const script = example();
    const [first, question] = script.cues;
    const scene = (id: string, unit: number, quote: string) => ({
      ...first, id, start: { anchor: source.units[unit].unit, quote }, end: undefined,
    });
    write({ ...script, cues: [question, scene('c', 1, 'quente para o frio'), scene('b', 1, 'O calor flui'), scene('a', 0, 'energia interna')] });
    const { script: served } = await get();
    expect(served.cues.map((cue: { id: string }) => cue.id)).toEqual(['a', 'b', 'c', 'q01']);
  });

  it('GET sem roteiro ou com roteiro inválido ainda devolve as unidades', async () => {
    expect((await get()).script).toEqual({ status: 'none' });
    write({ ...example(), schema: 'SEGREDO' });
    const body = await get();
    expect(body.script).toEqual({ status: 'invalid', errorCount: 1 });
    expect(body.units).toHaveLength(2);
    const logged = JSON.stringify([logger.info, logger.warn, logger.error].flatMap((fn) => vi.mocked(fn).mock.calls));
    expect(logged).not.toMatch(/SEGREDO|Física|fisica/);
  });

  it('roteiro:check valida sem alterar o banco', { timeout: 120_000 }, async () => {
    const home = join(env.vaultPath, 'home');
    mkdirSync(home);
    const check = (...args: string[]) =>
      new Promise<{ code: number; out: string }>((done) => {
        execFile(
          resolve('node_modules/.bin/tsx'),
          ['scripts/roteiro-check.ts', ...args],
          { env: { ...process.env, ZETEL_HOME: home } },
          (error, stdout, stderr) => done({ code: error ? Number(error.code) : 0, out: stdout + stderr }),
        );
      });

    expect((await check(seeded.slug)).code).toBe(1);
    expect(readdirSync(home)).toEqual([]);

    const setting = env.db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, '')");
    for (const entry of state.settings) setting.run(...entry);
    // Migration 013 pendente: o comando não pode aplicar as que faltam.
    env.db.exec("DELETE FROM schema_migrations WHERE name LIKE '013%'");
    const dbPath = join(home, 'zetel.db');
    await env.db.backup(dbPath);
    const wal = new Database(dbPath);
    wal.pragma('journal_mode = WAL');
    wal.close();
    const before = readFileSync(dbPath);

    // Cada execução sobe um processo: as independentes rodam juntas.
    const [none, unknown] = await Promise.all([check(seeded.slug), check('nao-existe')]);
    expect(none).toEqual({ code: 0, out: expect.stringContaining('Nenhum roteiro encontrado') });
    expect(unknown.code).toBe(1);
    write();
    expect(await check(seeded.slug)).toMatchObject({ code: 0, out: expect.stringContaining('fisica-termica') });
    const disguised = example();
    Object.assign(disguised.cues[0], { kind: 'image', asset: 'imagens/v01.png' });
    mkdirSync(join(dir, 'imagens'));
    writeFileSync(join(dir, 'imagens', 'v01.png'), '<p>cena</p>');
    write(disguised);
    expect(await check(seeded.slug)).toMatchObject({ code: 1, out: expect.stringContaining('v01: o conteúdo de "asset"') });
    write(JSON.stringify(example()).replace('"calor","prompt"', '"falta","prompt"'));
    mkdirSync(join(dir, '..', 'sem-fonte'));
    writeFileSync(join(dir, '..', 'sem-fonte', 'roteiro.json'), '{}');
    const { code, out } = await check(seeded.slug);
    expect(code).toBe(1);
    expect(out).toContain('q01: ');
    expect(out).toContain('nenhuma fonte do Zetel');
    expect(readFileSync(dbPath).equals(before)).toBe(true);
  });
});
