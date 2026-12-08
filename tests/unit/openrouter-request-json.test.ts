import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { logger } = await import('@/lib/logger');
const { requestJson } = await import('@/lib/openrouter');

function stubFetch(payload: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const BASE = { apiKey: 'k', model: 'm/x', system: 's', user: 'u', maxTokens: 100 };

afterEach(() => vi.unstubAllGlobals());

describe('requestJson', () => {
  it('envia reasoning só quando pedido', async () => {
    const fetchMock = stubFetch({ choices: [{ message: { content: 'ok' } }] });
    await requestJson({ ...BASE, reasoning: { effort: 'low' } });
    await requestJson(BASE);
    const bodies = fetchMock.mock.calls.map((call) => JSON.parse((call as unknown as [string, RequestInit])[1].body as string));
    expect(bodies[0].reasoning).toEqual({ effort: 'low' });
    expect(bodies[1]).not.toHaveProperty('reasoning');
  });

  it('resposta vazia por raciocínio loga motivo e contagens, sem conteúdo', async () => {
    stubFetch({
      choices: [{ message: { content: null, reasoning: 'pensamento secreto' }, finish_reason: 'length' }],
      usage: { completion_tokens: 100, completion_tokens_details: { reasoning_tokens: 100 } },
    });
    await expect(requestJson(BASE)).rejects.toThrow('sem conteúdo');
    expect(logger.warn).toHaveBeenCalledWith('openrouter requestJson empty content', {
      model: 'm/x',
      finish: 'length',
      completionTokens: 100,
      reasoningTokens: 100,
    });
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain('secreto');
  });
});
