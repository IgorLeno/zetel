import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupTempEnv, makeTempEnv, type TempEnv } from '@/tests/helpers/temp-env';

const state = vi.hoisted(() => ({
  env: null as TempEnv | null,
  settings: {} as Record<string, string | null>,
}));

vi.mock('@/lib/db', () => ({ getDb: () => state.env!.db }));
vi.mock('@/lib/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/settings')>()),
  getSetting: vi.fn((key: string) => state.settings[key] ?? null),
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

const { POST } = await import('@/app/api/zetels/[id]/conversations/import/route');
const { createZetel } = await import('@/lib/zetel-service');
const { requestJson } = await import('@/lib/openrouter');

const ID = '6b171765-962c-83e8-83db-f9f066a7843e';
const FIXTURE = readFileSync(resolve(__dirname, '../fixtures/chatgpt-share/conversation.json'), 'utf8');

function post(zetelId: string, body: unknown, headers: Record<string, string> = { 'Content-Type': 'application/json' }) {
  return POST(
    new Request(`http://localhost:3000/api/zetels/${zetelId}/conversations/import`, {
      method: 'POST',
      headers: { Host: 'localhost:3000', ...headers },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: zetelId }) },
  );
}

describe('POST /api/zetels/[id]/conversations/import (SPEC-021 tarefa 004)', () => {
  let zetelId: string;
  let slug: string;
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    state.env = makeTempEnv();
    state.env.db.pragma('foreign_keys = ON');
    const zetel = createZetel(state.env.db, state.env.vaultPath, 'Radiação');
    zetelId = zetel.id;
    slug = zetel.slug;
    state.settings = { vault_path: state.env.vaultPath };
    fetchMock.mockImplementation(
      async () => new Response(FIXTURE, { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanupTempEnv(state.env!);
  });

  it('importa e devolve status e contagens', async () => {
    vi.mocked(requestJson).mockResolvedValueOnce({
      content: `---\nzetel_report: 1\nzetel: ${slug}\ntitle: "x"\ndate: 2026-12-07\n---\n\n## Resumo\n\nResumo.\n`,
      usage: null,
    });
    const res = await post(zetelId, { link: `https://chatgpt.com/share/${ID}` });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'imported', counts: { messages: 7, attempts: 1 } });
    expect(fetchMock).toHaveBeenCalledWith(`https://chatgpt.com/backend-api/share/${ID}`, expect.anything());
  });

  it.each([
    [{ link: 'lixo' }, 400, 'invalid_link'],
    [{ link: `https://chatgpt.com/c/${ID}` }, 400, 'private_link'],
    [{}, 400, 'invalid_link'],
    [{ link: 42 }, 400, 'invalid_link'],
  ])('%j → %i %s', async (body, status, reason) => {
    const res = await post(zetelId, body);
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ reason });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('compartilhamento apagado → 404 not_found; falha de busca → 502', async () => {
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }));
    let res = await post(zetelId, { link: `https://chatgpt.com/share/${ID}` });
    expect([res.status, (await res.json()).reason]).toEqual([404, 'not_found']);

    fetchMock.mockImplementationOnce(async () => new Response('x', { status: 503 }));
    res = await post(zetelId, { link: `https://chatgpt.com/share/${ID}` });
    expect([res.status, (await res.json()).reason]).toEqual([502, 'fetch_failed']);
  });

  it('Zetel inexistente → 404 zetel_not_found', async () => {
    const res = await post('nao-existe', { link: `https://chatgpt.com/share/${ID}` });
    expect([res.status, (await res.json()).reason]).toEqual([404, 'zetel_not_found']);
  });

  it('sem vault configurado → 400', async () => {
    state.settings = {};
    const res = await post(zetelId, { link: `https://chatgpt.com/share/${ID}` });
    expect(res.status).toBe(400);
  });

  it('exige same-origin e JSON', async () => {
    let res = await post(zetelId, { link: 'x' }, { 'Content-Type': 'application/json', Origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    res = await post(zetelId, { link: 'x' }, { 'Content-Type': 'text/plain' });
    expect(res.status).toBe(415);
  });
});
