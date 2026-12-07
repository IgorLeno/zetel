/**
 * Importação de uma conversa do ChatGPT pelo link de compartilhamento
 * (SPEC-021 RF1–RF6, D3/D4).
 *
 * link → chave OpenRouter → JSON do compartilhamento → transcrição em memória
 * → identidade `(zetel, 'chatgpt-share:<uuid>', sha256 da transcrição)`:
 * já existe = `unchanged` sem chamar a IA; senão destila o Relatório Zetel e
 * grava pelo núcleo da SPEC-018 (`importOne`). O JSON e a transcrição nunca
 * são gravados; logs só com IDs internos e contagens.
 */
import type Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { parseShareLink, renderTranscript, type SharedConversation, type TranscriptCounts } from './chatgpt-share';
import { fetchSharedConversation, ShareFetchError } from './chatgpt-share-fetch';
import { distillConversation } from './conversation-distill';
import { resolveCurationModel } from './curation-service';
import { logger } from './logger';
import { readApiKey } from './openrouter';
import { importOne } from './report-import-service';
import { getZetelById } from './zetel-service';

export type ConversationImportCode =
  | 'invalid_link'
  | 'private_link'
  | 'zetel_not_found'
  | 'no_api_key'
  | 'busy'
  | 'not_found'
  | 'fetch_failed'
  | 'empty_conversation'
  | 'distill_failed';

export class ConversationImportError extends Error {
  constructor(readonly code: ConversationImportCode) {
    super(code);
  }
}

export interface ConversationImportResult {
  status: 'imported' | 'new_version' | 'unchanged';
  counts: TranscriptCounts & { attempts: number };
}

const DEFAULT_TITLE = 'Conversa do ChatGPT';

/** Uma importação por (Zetel, conversa) por vez: evita destilar duas vezes. */
const inFlight = new Set<string>();

export async function importSharedConversation(
  db: Database.Database,
  vaultPath: string,
  zetelId: string,
  link: string,
  fetchImpl?: typeof fetch,
): Promise<ConversationImportResult> {
  const parsed = parseShareLink(link);
  if (!parsed.ok) throw new ConversationImportError(parsed.reason);
  const zetel = getZetelById(db, zetelId);
  if (!zetel || zetel.trashedAt) throw new ConversationImportError('zetel_not_found');

  let apiKey: string;
  try {
    apiKey = readApiKey();
  } catch {
    throw new ConversationImportError('no_api_key');
  }

  const key = `${zetelId}:${parsed.id}`;
  if (inFlight.has(key)) throw new ConversationImportError('busy');
  inFlight.add(key);
  try {
    let conversation: SharedConversation;
    try {
      conversation = await fetchSharedConversation(parsed.id, fetchImpl);
    } catch (error) {
      if (error instanceof ShareFetchError) throw new ConversationImportError(error.code);
      throw error;
    }

    const { text, counts } = renderTranscript(conversation);
    if (counts.messages === 0) throw new ConversationImportError('empty_conversation');

    const channelPath = `chatgpt-share:${parsed.id}`;
    const contentHash = createHash('sha256').update(text).digest('hex');
    const known = db
      .prepare('SELECT 1 FROM channel_imports WHERE zetel_id = ? AND channel_path = ? AND content_hash = ?')
      .get(zetelId, channelPath, contentHash);
    if (known) {
      logger.info('chatgpt conversation unchanged', { zetelId });
      return { status: 'unchanged', counts: { ...counts, attempts: 0 } };
    }

    const date = localDate(conversation.create_time);
    const distilled = await distillConversation({
      apiKey,
      model: resolveCurationModel(),
      slug: zetel.slug,
      title: typeof conversation.title === 'string' && conversation.title.trim() ? conversation.title : DEFAULT_TITLE,
      date,
      transcript: text,
    });
    if (!distilled.ok) throw new ConversationImportError('distill_failed');

    const replaced = importOne(
      db,
      vaultPath,
      zetelId,
      zetel.slug,
      {
        fileName: `${date}-chatgpt-${parsed.id.slice(0, 8)}.md`,
        channelPath,
        contentHash,
        markdown: distilled.markdown,
        parsed: distilled.parsed,
      },
      [],
      'chatgpt_share',
    );
    const status = replaced ? 'new_version' : 'imported';
    logger.info('chatgpt conversation imported', { zetelId, status, ...counts, attempts: distilled.attempts });
    return { status, counts: { ...counts, attempts: distilled.attempts } };
  } finally {
    inFlight.delete(key);
  }
}

/** `AAAA-MM-DD` no fuso do servidor (o do Igor); sem data válida, hoje. */
function localDate(epochSeconds: unknown): string {
  const date =
    typeof epochSeconds === 'number' && Number.isFinite(epochSeconds) ? new Date(epochSeconds * 1000) : new Date();
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${valid.getFullYear()}-${pad(valid.getMonth() + 1)}-${pad(valid.getDate())}`;
}
