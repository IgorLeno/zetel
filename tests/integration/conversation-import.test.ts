import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupTempEnv, makeTempEnv, type TempEnv } from '@/tests/helpers/temp-env';

vi.mock('@/lib/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/settings')>()),
  getSetting: vi.fn(() => null),
  setSetting: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@/lib/openrouter', () => ({
  readApiKey: vi.fn(() => 'test-key'),
  requestJson: vi.fn(),
}));
vi.mock('@/lib/openrouter-diagnostics', () => ({ effectiveChatModel: vi.fn(() => 'chat/model') }));

const { logger } = await import('@/lib/logger');
const { readApiKey, requestJson } = await import('@/lib/openrouter');
const { createZetel, trashZetel } = await import('@/lib/zetel-service');
const { curateImport } = await import('@/lib/curation-service');
const { ConversationImportError, importSharedConversation } = await import('@/lib/conversation-import-service');

const mockedRequest = vi.mocked(requestJson);
const ID = '6b171765-962c-83e8-83db-f9f066a7843e';
const LINK = `https://chatgpt.com/share/${ID}`;
const FIXTURE = readFileSync(resolve(__dirname, '../fixtures/chatgpt-share/conversation.json'), 'utf8');
/** Frase da transcrição que o relatório destilado nunca repete. */
const RAW_ONLY = 'Repare no diagrama';

function shareFetch(body: string = FIXTURE): typeof fetch {
  return vi.fn(async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })) as never;
}

function report(slug: string, title = 'Corpo negro'): string {
  return [
    '---',
    'zetel_report: 1',
    `zetel: ${slug}`,
    `title: "${title}"`,
    'date: 2026-12-07',
    '---',
    '',
    '## Resumo',
    '',
    'Lei de Stefan-Boltzmann: potência cresce com T^4.',
    '',
    '## Conceitos',
    '',
    '### Corpo negro',
    '',
    'Absorve toda a radiação incidente.',
    '',
  ].join('\n');
}

function allVaultText(dir: string): string {
  let out = '';
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    out += statSync(path).isDirectory() ? allVaultText(path) : readFileSync(path, 'utf8');
  }
  return out;
}

function allDbText(env: TempEnv): string {
  const tables = env.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
  return tables.map(({ name }) => JSON.stringify(env.db.prepare(`SELECT * FROM "${name}"`).all())).join('\n');
}

function logged(): string {
  return JSON.stringify(Object.values(logger).flatMap((fn) => (fn as ReturnType<typeof vi.fn>).mock.calls));
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ConversationImportError) return error.code;
    throw error;
  }
  return 'resolved';
}

describe('importSharedConversation (SPEC-021 tarefa 004)', () => {
  let env: TempEnv;
  let zetelId: string;
  let slug: string;

  beforeEach(() => {
    vi.clearAllMocks();
    mockedRequest.mockReset();
    env = makeTempEnv();
    env.db.pragma('foreign_keys = ON');
    const zetel = createZetel(env.db, env.vaultPath, 'Radiação');
    zetelId = zetel.id;
    slug = zetel.slug;
  });

  afterEach(() => cleanupTempEnv(env));

  it('importa o relatório destilado como material, sem gravar a conversa bruta', async () => {
    mockedRequest.mockResolvedValueOnce({ content: report(slug), usage: null });
    const result = await importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch());

    expect(result.status).toBe('imported');
    expect(result.counts).toMatchObject({ messages: 7, omitted: 9, images: 1, truncated: 0, attempts: 1 });

    const row = env.db
      .prepare(
        `SELECT ci.channel_path, ci.content_hash, ci.status, f.filename, f.source_kind, f.source_path
         FROM channel_imports ci JOIN zetel_files f ON f.id = ci.file_id WHERE ci.zetel_id = ?`,
      )
      .get(zetelId) as Record<string, string>;
    expect(row).toMatchObject({ channel_path: `chatgpt-share:${ID}`, status: 'imported', source_kind: 'chatgpt_share' });
    expect(row.content_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.filename).toMatch(/^relatorios\/.+\.md$/);
    const saved = readFileSync(join(env.vaultPath, 'zetels', slug, 'arquivos', row.filename), 'utf8');
    expect(saved).toBe(report(slug));

    expect(allVaultText(env.vaultPath)).not.toContain(RAW_ONLY);
    expect(allDbText(env)).not.toContain(RAW_ONLY);
    expect(logged()).not.toContain(RAW_ONLY);
    expect(logged()).not.toContain(ID);
  });

  it('mesma conversa de novo: unchanged sem chamar a IA', async () => {
    mockedRequest.mockResolvedValueOnce({ content: report(slug), usage: null });
    await importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch());
    const again = await importSharedConversation(env.db, env.vaultPath, zetelId, `${LINK}?x=1`, shareFetch());

    expect(again.status).toBe('unchanged');
    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(env.db.prepare('SELECT COUNT(*) AS n FROM channel_imports').get()).toEqual({ n: 1 });
  });

  it('conversa continuada vira nova versão e a anterior é superseded', async () => {
    mockedRequest
      .mockResolvedValueOnce({ content: report(slug), usage: null })
      .mockResolvedValueOnce({ content: report(slug, 'Corpo negro II'), usage: null });
    await importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch());

    const longer = JSON.parse(FIXTURE);
    const last = longer.linear_conversation.at(-1);
    last.message.content.parts[0].text = 'Entendi, obrigado. E a lei de Wien?';
    const result = await importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch(JSON.stringify(longer)));

    expect(result.status).toBe('new_version');
    const statuses = env.db.prepare('SELECT status FROM channel_imports ORDER BY imported_at').all();
    expect(statuses).toEqual([{ status: 'superseded' }, { status: 'imported' }]);
  });

  it('o relatório importado passa pela curadoria da SPEC-018', async () => {
    mockedRequest.mockResolvedValueOnce({ content: report(slug), usage: null });
    await importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch());
    const { id: importId } = env.db.prepare('SELECT id FROM channel_imports').get() as { id: string };

    mockedRequest.mockResolvedValueOnce({ content: JSON.stringify({ candidatos: [] }), usage: null });
    await expect(curateImport(env.db, env.vaultPath, zetelId, importId)).resolves.toMatchObject({ status: 'curated' });
  });

  it('distill_failed não grava nada', async () => {
    mockedRequest.mockResolvedValue({ content: 'texto solto', usage: null });
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch()))).toBe('distill_failed');
    expect(env.db.prepare('SELECT COUNT(*) AS n FROM channel_imports').get()).toEqual({ n: 0 });
    expect(env.db.prepare('SELECT COUNT(*) AS n FROM zetel_files').get()).toEqual({ n: 0 });
  });

  it('valida link e chave antes de buscar', async () => {
    const fetchImpl = shareFetch();
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, 'lixo', fetchImpl))).toBe('invalid_link');
    expect(
      await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, `https://chatgpt.com/c/${ID}`, fetchImpl)),
    ).toBe('private_link');
    vi.mocked(readApiKey).mockImplementationOnce(() => {
      throw new Error('sem chave');
    });
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, fetchImpl))).toBe('no_api_key');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('erros de busca e Zetel inexistente ou na lixeira', async () => {
    const notFound = vi.fn(async () => new Response('{}', { status: 404 })) as never;
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, notFound))).toBe('not_found');
    const broken = vi.fn(async () => new Response('x', { status: 500 })) as never;
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, broken))).toBe('fetch_failed');
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, 'nao-existe', LINK, shareFetch()))).toBe(
      'zetel_not_found',
    );
    trashZetel(env.db, env.vaultPath, zetelId);
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch()))).toBe(
      'zetel_not_found',
    );
    expect(mockedRequest).not.toHaveBeenCalled();
  });

  it('conversa sem falas não chama a IA', async () => {
    const empty = JSON.stringify({ title: 'x', linear_conversation: [{ id: 'r', parent: null, children: [] }] });
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch(empty)))).toBe(
      'empty_conversation',
    );
    expect(mockedRequest).not.toHaveBeenCalled();
  });

  it('a mesma conversa em paralelo: a segunda recebe busy', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mockedRequest.mockImplementationOnce(async () => {
      await gate;
      return { content: report(slug), usage: null };
    });
    const first = importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch());
    await vi.waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(1));
    expect(await codeOf(importSharedConversation(env.db, env.vaultPath, zetelId, LINK, shareFetch()))).toBe('busy');
    release();
    await expect(first).resolves.toMatchObject({ status: 'imported' });
  });
});
