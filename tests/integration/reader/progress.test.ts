import Database from 'better-sqlite3';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addFile, processPdfFiles, processZetel, removeFile } from '@/lib/ingestao-service';
import { logger } from '@/lib/logger';
import { runMigrations } from '@/lib/migrate';
import { getProgress, saveProgress } from '@/lib/study-progress-service';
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
const { PATCH } = await import('@/app/api/zetels/[id]/reader/[fileId]/progress/route');

const ctx = (id: string, fileId: string) => ({ params: Promise.resolve({ id, fileId }) });
const get = async (id: string, fileId: string) => (await GET(new Request('http://localhost/'), ctx(id, fileId))).json();
const patch = (id: string, fileId: string, body: unknown) =>
  PATCH(new Request('http://localhost/', {
    method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body),
  }), ctx(id, fileId));

const answer = (db: Database.Database, fileId: string) =>
  db.prepare(
    `INSERT INTO study_answers (file_id, cue_id, revision, concept_id, attempt, mode, result, created_at)
     VALUES (?, 'c1', 1, 'k1', 1, 'texto', 'visto', '2026-12-30')`,
  ).run(fileId);
const count = (db: Database.Database, table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

describe('progresso do leitor', () => {
  let seeded: SeededZetel;
  let save: (body: unknown) => Promise<Response>;

  beforeEach(() => {
    state.env = makeTempEnv();
    state.env.db.pragma('foreign_keys = ON'); // igual ao singleton (lib/db.ts)
    state.settings.clear();
    state.settings.set('vault_path', state.env.vaultPath);
    vi.clearAllMocks();
    seeded = seedZetelWithFile(state.env.db, state.env.vaultPath, {
      filename: 'segredo.md',
      content: '# Um\n\nTexto um.\n\n# Dois\n\nTexto dois.\n',
    });
    processZetel(state.env.db, state.env.vaultPath, seeded.zetelId);
    save = (body) => patch(seeded.zetelId, seeded.fileId, body);
  });
  afterEach(() => {
    cleanupTempEnv(state.env!);
    state.env = null;
  });

  it('sem gravação é null; duas gravações mantêm a última posição e somam os trechos', async () => {
    expect((await get(seeded.zetelId, seeded.fileId)).progress).toBeNull();
    const first = await save({ unit: 'segredo--um', word: 3, read: { 'segredo--um': [[0, 0.5]] } });
    expect(first.status).toBe(204);
    expect(await first.text()).toBe('');
    expect((await save({ unit: 'segredo--dois', word: 1, read: { 'segredo--um': [[0.5, 0.75]], 'segredo--dois': [[0, 0.2]] } })).status).toBe(204);
    expect((await get(seeded.zetelId, seeded.fileId)).progress).toEqual({
      unit: 'segredo--dois',
      word: 1,
      read: { 'segredo--um': [[0, 0.75]], 'segredo--dois': [[0, 0.2]] },
      recap: null,
    });
    expect(count(state.env!.db, 'reading_progress')).toBe(1);
  });

  it('salvar a posição não apaga o resumo do Retomar', () => {
    const { db } = state.env!;
    saveProgress(db, seeded.fileId, { unit: 'segredo--um', word: 0, read: {} });
    db.prepare(`UPDATE reading_progress SET recap = 'r', recap_unit = 'segredo--um', recap_word = 2`).run();
    saveProgress(db, seeded.fileId, { unit: 'segredo--dois', word: 1, read: {} });
    expect(getProgress(db, seeded.fileId)).toEqual({
      unit: 'segredo--dois', word: 1, read: {}, recap: { text: 'r', unit: 'segredo--um', word: 2 },
    });
  });

  it('400 para corpo inválido, sem gravar nada', async () => {
    const ok = { unit: 'segredo--um', word: 0, read: {} };
    const many = Array.from({ length: 201 }, (_, i) => [i / 201, i / 201]);
    const invalid: unknown[] = [
      '{', null, [], {},
      { ...ok, unit: 'nao-existe' }, { ...ok, unit: 'p1' }, { ...ok, unit: 3 },
      { ...ok, word: -1 }, { ...ok, word: 1.5 }, { ...ok, word: '1' }, { ...ok, word: 1e300 },
      { ...ok, read: null }, { ...ok, read: [] }, { ...ok, read: { 'segredo--um': 1 } },
      { ...ok, read: { 'nao-existe': [[0, 1]] } },
      { ...ok, read: { 'segredo--um': [[0, 1.1]] } }, { ...ok, read: { 'segredo--um': [[-0.1, 1]] } },
      { ...ok, read: { 'segredo--um': [[0.5, 0.2]] } }, { ...ok, read: { 'segredo--um': [[0]] } },
      { ...ok, read: { 'segredo--um': [[0, '1']] } }, { ...ok, read: { 'segredo--um': [null] } },
      { ...ok, read: { 'segredo--um': many } },
      { ...ok, read: { 'segredo--um': many.slice(0, 101), 'segredo--dois': many.slice(0, 100) } },
    ];
    for (const body of invalid) expect((await save(body)).status, JSON.stringify(body)?.slice(0, 80)).toBe(400);
    expect(count(state.env!.db, 'reading_progress')).toBe(0);
    expect((await save({ ...ok, read: { 'segredo--um': many.slice(0, 200) } })).status).toBe(204);
  });

  it('mesmo 404 para arquivo de outro Zetel, inexistente e Zetel na lixeira', async () => {
    const { db, vaultPath } = state.env!;
    const other = seedZetelWithFile(db, vaultPath, { displayName: 'Outro' });
    const body = { unit: 'segredo--um', word: 0, read: {} };
    const responses: Response[] = [
      await patch(other.zetelId, seeded.fileId, body),
      await patch(seeded.zetelId, 'nao-existe', body),
    ];
    db.prepare('UPDATE zetels SET trashed_at = ? WHERE id = ?').run('2026-12-30', seeded.zetelId);
    responses.push(await save(body));
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404]);
    expect(new Set(await Promise.all(responses.map((r) => r.text()))).size).toBe(1);
    expect(count(db, 'reading_progress')).toBe(0);
  });

  it('PDF aceita só páginas que existem, e o sem texto guarda a página', async () => {
    const { db, vaultPath } = state.env!;
    for (const [name, pages] of [['livro.pdf', [['Um.'], ['Dois.']]], ['scan.pdf', [[], []]]] as [string, string[][]][]) {
      const src = join(vaultPath, name);
      writeFileSync(src, buildFixturePdf({ pages }));
      const { id } = addFile(db, vaultPath, seeded.zetelId, src);
      await processPdfFiles(db, vaultPath, seeded.zetelId);
      expect((await get(seeded.zetelId, id)).progress).toBeNull();
      for (const unit of ['p0', 'p3', 'p02', 'p', 'segredo--um']) {
        expect((await patch(seeded.zetelId, id, { unit, word: 0, read: {} })).status, unit).toBe(400);
      }
      expect((await patch(seeded.zetelId, id, { unit: 'p2', word: 0, read: {} })).status).toBe(204);
      expect((await get(seeded.zetelId, id)).progress).toMatchObject({ unit: 'p2', word: 0 });
    }
  });

  it('posição em unidade que sumiu ao reprocessar continua legível', async () => {
    const { db, vaultPath } = state.env!;
    await save({ unit: 'segredo--dois', word: 2, read: {} });
    writeFileSync(join(vaultPath, 'zetels', seeded.slug, 'arquivos', 'segredo.md'), '# Novo\n\nOutro texto.\n');
    processZetel(db, vaultPath, seeded.zetelId);
    const body = await get(seeded.zetelId, seeded.fileId);
    expect(body.units.map((u: { unit: string }) => u.unit)).toEqual(['segredo--novo']);
    expect(body.progress).toMatchObject({ unit: 'segredo--dois', word: 2 });
  });

  it('remover o arquivo apaga progresso e respostas', async () => {
    const { db, vaultPath } = state.env!;
    await save({ unit: 'segredo--um', word: 0, read: {} });
    answer(db, seeded.fileId);
    removeFile(db, vaultPath, seeded.zetelId, seeded.fileId);
    expect(count(db, 'reading_progress')).toBe(0);
    expect(count(db, 'study_answers')).toBe(0);
  });

  it('logs só com IDs e contagens', async () => {
    await save({ unit: 'segredo--um', word: 0, read: { 'segredo--um': [[0, 1]] } });
    await save({ unit: 'nao-existe', word: 0, read: {} });
    const logged = JSON.stringify([logger.info, logger.warn, logger.error].flatMap((fn) => vi.mocked(fn).mock.calls));
    expect(logged).toContain(seeded.fileId);
    expect(logged).not.toMatch(/segredo|nao-existe/);
  });
});

describe('migration 013 sobre banco na versão 012 com dados', () => {
  it('não perde nada, roda duas vezes e apaga em cascata', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(`CREATE TABLE schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, applied_at TEXT NOT NULL)`);
    const dir = join(process.cwd(), 'migrations');
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql') && f < '013_').sort()) {
      db.exec(readFileSync(join(dir, name), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(name, '2026-01-01');
    }
    db.exec(`
      INSERT INTO settings VALUES ('vault_path', '/v', '2026');
      INSERT INTO zetels (id, slug, display_name, created_at, updated_at) VALUES ('z1', 'um', 'Um', '2026', '2026'), ('z2', 'dois', 'Dois', '2026', '2026');
      INSERT INTO zetel_files (id, zetel_id, filename, content_hash, page_count, extraction_status, source_url, source_kind, created_at, updated_at)
        VALUES ('f1', 'z1', 'a.md', 'h', NULL, NULL, 'https://x', 'channel', '2026', '2026'), ('f2', 'z1', 'b.pdf', 'h', 1, 'ok', NULL, NULL, '2026', '2026'),
               ('f3', 'z2', 'c.md', 'h', NULL, NULL, NULL, NULL, '2026', '2026');
      INSERT INTO zetel_pages (zetel_id, page_index, heading, anchor, content_text, content_hash, created_at) VALUES ('z1', 0, 'A', 'a--a', 't', 'h', '2026');
      INSERT INTO pdf_pages VALUES ('f2', 1, 't', 'h', 1);
      INSERT INTO pdf_sections VALUES ('f2', 0, 'S', 1, 1, 1);
      INSERT INTO study_sessions (id, zetel_id, title, status, created_at, updated_at, last_active_at) VALUES ('s1', 'z1', 'S', 'active', '2026', '2026', '2026');
      INSERT INTO chat_messages (id, zetel_id, role, content, model, created_at, meta, session_id) VALUES ('m1', 'z1', 'user', 'oi', 'm', '2026', '{}', 's1');
      INSERT INTO passages_fts VALUES ('t', 'z1', 'pdf', 'f2', '1');
      INSERT INTO tutor_profiles (id, name, axes, tone, created_at, updated_at) VALUES ('t1', 'T', '{}', 'x', '2026', '2026');
      INSERT INTO channel_imports VALUES ('i1', 'z1', 'f1', 'c', 'h', 'imported', NULL, '2026');
      INSERT INTO curation_candidates VALUES ('c1', 'i1', 'nota', 'a--a', '{}', 'pending', NULL);
    `);
    const tables = (db.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migrations'`,
    ).all() as { name: string }[]).map((t) => t.name);
    const dump = () => tables.map((name) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]);
    const before = dump();
    // Toda tabela do app entra com dado: uma tabela nova sem linha aqui não provaria nada.
    expect(before.filter(([, rows]) => rows.length === 0)).toEqual([]);

    runMigrations(db);
    runMigrations(db); // segundo boot: nada a aplicar
    // O arquivo em si também pode rodar de novo.
    db.exec(readFileSync(join(dir, '013_study_reader.sql'), 'utf8'));
    expect(dump()).toEqual(before);
    expect(db.prepare(`SELECT COUNT(*) AS n FROM schema_migrations WHERE name = '013_study_reader.sql'`).get()).toEqual({ n: 1 });
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);

    for (const id of ['f1', 'f2', 'f3']) {
      saveProgress(db, id, { unit: 'p1', word: 0, read: {} });
      answer(db, id);
    }
    expect(() => answer(db, 'nao-existe')).toThrow(/FOREIGN KEY/);
    db.prepare(`DELETE FROM zetel_files WHERE id = 'f1'`).run();
    expect([count(db, 'reading_progress'), count(db, 'study_answers')]).toEqual([2, 2]);
    db.prepare(`DELETE FROM zetels WHERE id = 'z1'`).run();
    expect(db.prepare('SELECT file_id FROM reading_progress').all()).toEqual([{ file_id: 'f3' }]);
    expect(db.prepare('SELECT file_id FROM study_answers').all()).toEqual([{ file_id: 'f3' }]);
    db.close();
  });
});
