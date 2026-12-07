import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { logger } = await import('@/lib/logger');
const { MAX_SHARE_BYTES, ShareFetchError, fetchSharedConversation } = await import('@/lib/chatgpt-share-fetch');

const ID = '6b171765-962c-83e8-83db-f9f066a7843e';
const FIXTURE = readFileSync(resolve(__dirname, '../fixtures/chatgpt-share/conversation.json'), 'utf8');

function jsonResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, ...init });
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ShareFetchError) return error.code;
    throw error;
  }
  return 'resolved';
}

describe('fetchSharedConversation', () => {
  it('busca a URL fixa do endpoint, sem credenciais e sem seguir redirect', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(FIXTURE));
    const conversation = await fetchSharedConversation(ID, fetchImpl);

    expect(conversation.current_node).toBe('00000000-0000-4000-8000-000000000017');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://chatgpt.com/backend-api/share/${ID}`);
    expect(init.redirect).toBe('error');
    expect(init.credentials).toBe('omit');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('recusa id que não é uuid sem chamar a rede', async () => {
    const fetchImpl = vi.fn();
    for (const id of ['', '../x', `${ID}/../../c`, 'abc', `${ID}?x=1`]) {
      expect(await codeOf(fetchSharedConversation(id, fetchImpl))).toBe('fetch_failed');
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('404 vira not_found', async () => {
    expect(await codeOf(fetchSharedConversation(ID, async () => new Response('{}', { status: 404 })))).toBe('not_found');
  });

  it.each([
    ['500', async () => new Response('erro', { status: 500 })],
    ['HTML', async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })],
    ['JSON inválido', async () => jsonResponse('{nao json')],
    ['JSON sem conversa', async () => jsonResponse('{"title":"x"}')],
    ['JSON que não é objeto', async () => jsonResponse('[1,2]')],
    ['erro de rede/redirect', async () => {
      throw new TypeError('fetch failed');
    }],
    ['content-length acima do teto', async () =>
      jsonResponse('{}', { headers: { 'content-type': 'application/json', 'content-length': String(MAX_SHARE_BYTES + 1) } })],
  ])('%s vira fetch_failed', async (_name, fetchImpl) => {
    expect(await codeOf(fetchSharedConversation(ID, fetchImpl as typeof fetch))).toBe('fetch_failed');
  });

  it('corpo sem content-length acima do teto é cortado na leitura', async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(0x20);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent > MAX_SHARE_BYTES) return controller.close();
        sent += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    const result = await codeOf(fetchSharedConversation(ID, async () => jsonResponse(body as unknown as string)));
    expect(result).toBe('fetch_failed');
    expect(sent).toBeLessThanOrEqual(MAX_SHARE_BYTES + 2 * chunk.byteLength);
  });

  it('timeout aborta e vira fetch_failed', async () => {
    const fetchImpl = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    expect(await codeOf(fetchSharedConversation(ID, fetchImpl as unknown as typeof fetch, 10))).toBe('fetch_failed');
  });

  it('não loga link, uuid nem conteúdo', async () => {
    await fetchSharedConversation(ID, async () => jsonResponse(FIXTURE));
    await codeOf(fetchSharedConversation(ID, async () => new Response('', { status: 500 })));
    const logged = JSON.stringify(Object.values(logger).flatMap((fn) => (fn as ReturnType<typeof vi.fn>).mock.calls));
    expect(logged).not.toContain(ID);
    expect(logged).not.toContain('Stefan');
  });
});
