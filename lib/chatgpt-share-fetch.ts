/**
 * Busca de uma conversa compartilhada do ChatGPT (SPEC-021 RF2, RNF6).
 *
 * - Host fixo: só o `<uuid>` vem de fora, validado antes de montar a URL; o
 *   servidor nunca busca endereço vindo do cliente (sem SSRF).
 * - Sem cookies/credenciais, sem seguir redirect, timeout cobrindo a leitura
 *   do corpo e teto de bytes lido em streaming (o endpoint responde chunked).
 * - Endpoint interno e não documentado: qualquer forma inesperada vira
 *   `fetch_failed`, nunca exceção crua. Nada do corpo ou do uuid vai a log.
 */
import { logger } from './logger';
import { parseShareLink, type SharedConversation } from './chatgpt-share';

export const SHARE_FETCH_TIMEOUT_MS = 20_000;
export const MAX_SHARE_BYTES = 20 * 1024 * 1024;

const SHARE_API = 'https://chatgpt.com/backend-api/share/';

export class ShareFetchError extends Error {
  constructor(readonly code: 'not_found' | 'fetch_failed') {
    super(code);
  }
}

export async function fetchSharedConversation(
  id: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = SHARE_FETCH_TIMEOUT_MS,
): Promise<SharedConversation> {
  // Mesma regra do link colado: o id precisa ser exatamente um uuid.
  const link = parseShareLink(`https://chatgpt.com/share/${id}`);
  if (!link.ok || link.id !== id.toLowerCase()) throw new ShareFetchError('fetch_failed');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetchImpl(`${SHARE_API}${link.id}`, {
        method: 'GET',
        headers: { accept: 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      });
    } catch {
      return fail('network');
    }

    if (res.status === 404) {
      logger.info('chatgpt share fetch', { status: 404 });
      throw new ShareFetchError('not_found');
    }
    if (res.status !== 200) return fail('status', res.status);
    if (!(res.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('content_type');
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > MAX_SHARE_BYTES) return fail('too_large');

    const body = await readBounded(res);
    if (body === null) return fail('too_large');

    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return fail('invalid_json');
    }
    if (!isConversation(data)) return fail('unexpected_shape');
    logger.info('chatgpt share fetch', { status: 200, bytes: Buffer.byteLength(body) });
    return data;
  } catch (error) {
    if (error instanceof ShareFetchError) throw error;
    // Abort no meio da leitura ou stream quebrado.
    return fail('read');
  } finally {
    clearTimeout(timer);
  }
}

function fail(reason: string, status?: number): never {
  logger.warn('chatgpt share fetch failed', status === undefined ? { reason } : { reason, status });
  throw new ShareFetchError('fetch_failed');
}

/** Corpo como texto, ou `null` se passar do teto (a leitura para ali). */
async function readBounded(res: Response): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SHARE_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isConversation(data: unknown): data is SharedConversation {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const record = data as Record<string, unknown>;
  const mapping = record.mapping;
  return (
    Array.isArray(record.linear_conversation) ||
    (typeof mapping === 'object' && mapping !== null && !Array.isArray(mapping))
  );
}
