/**
 * Conversa compartilhada do ChatGPT → transcrição em memória (SPEC-021 RF1, RF3).
 *
 * Puro: sem I/O, sem logs, sem LLM. A forma do JSON vem do endpoint interno
 * `backend-api/share/<uuid>` (ver `.agent/ARCHITECTURE.md`, seção SPEC-021);
 * o que não for reconhecido é omitido e contado, nunca lança.
 * A transcrição não é persistida: só alimenta a destilação (tarefa 003).
 */

/** Teto da transcrição enviada à IA (RNF4). */
export const MAX_TRANSCRIPT_CHARS = 400_000;

const SHARE_HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const SHARE_PATH = new RegExp(`^/share/(${UUID})/?$`, 'i');
const PRIVATE_PATH = new RegExp(`/c/${UUID}/?$`, 'i');

export type ShareLinkResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'invalid_link' | 'private_link' };

export function parseShareLink(input: string): ShareLinkResult {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: 'invalid_link' };
  }
  if (url.protocol !== 'https:' || !SHARE_HOSTS.has(url.hostname) || url.port || url.username || url.password) {
    return { ok: false, reason: 'invalid_link' };
  }
  const share = SHARE_PATH.exec(url.pathname);
  if (share) return { ok: true, id: share[1].toLowerCase() };
  if (PRIVATE_PATH.test(url.pathname)) return { ok: false, reason: 'private_link' };
  return { ok: false, reason: 'invalid_link' };
}

// ------------------------------------------------------------- forma do JSON

/** Só os campos lidos; tudo opcional porque o JSON vem de fora. */
export interface SharedMessage {
  author?: { role?: string };
  content?: { content_type?: string; parts?: unknown[] } & Record<string, unknown>;
  metadata?: { is_visually_hidden_from_conversation?: boolean } & Record<string, unknown>;
  recipient?: string;
}

export interface SharedNode {
  id: string;
  message?: SharedMessage | null;
  parent?: string | null;
  children?: string[];
}

export interface SharedConversation {
  title?: string;
  create_time?: number;
  mapping?: Record<string, SharedNode>;
  current_node?: string;
  linear_conversation?: SharedNode[];
}

/** Ramo ativo, da raiz até `current_node`. */
export function activeBranch(conversation: SharedConversation): SharedNode[] {
  if (Array.isArray(conversation.linear_conversation) && conversation.linear_conversation.length > 0) {
    return conversation.linear_conversation;
  }
  const mapping = conversation.mapping ?? {};
  const path: SharedNode[] = [];
  const seen = new Set<string>();
  let id = conversation.current_node;
  while (id && !seen.has(id) && Object.hasOwn(mapping, id)) {
    seen.add(id);
    path.push(mapping[id]);
    id = mapping[id].parent ?? undefined;
  }
  return path.reverse();
}

// -------------------------------------------------------------- transcrição

export interface TranscriptCounts {
  /** Mensagens que entraram na transcrição. */
  messages: number;
  /** Mensagens omitidas: sistema, ocultas, ferramenta sem imagem, raciocínio, tipos desconhecidos. */
  omitted: number;
  images: number;
  chars: number;
  /** Falas descartadas do começo para caber no teto. */
  truncated: number;
}

type Speaker = 'Igor' | 'ChatGPT';

const SPEAKER: Record<string, Speaker> = { user: 'Igor', assistant: 'ChatGPT', tool: 'ChatGPT' };
const TEXT_CONTENT = new Set(['text', 'multimodal_text']);

/** Linhas visíveis de uma mensagem; `[]` = omitida. */
function messageLines(message: SharedMessage, nextImage: () => number): string[] {
  const role = message.author?.role ?? '';
  if (!Object.hasOwn(SPEAKER, role)) return [];
  if (message.metadata?.is_visually_hidden_from_conversation === true) return [];
  // Recipient diferente de `all` = chamada de ferramenta (ex.: `bio`), não fala.
  if (message.recipient !== undefined && message.recipient !== 'all') return [];
  const content = message.content;
  if (!content || !TEXT_CONTENT.has(content.content_type ?? '') || !Array.isArray(content.parts)) return [];

  const lines: string[] = [];
  for (const part of content.parts) {
    if (typeof part === 'string') {
      // Texto de ferramenta (busca, legenda de imagem) não é fala de ninguém.
      if (role !== 'tool' && part.trim() !== '') lines.push(part.trim());
      continue;
    }
    if (!part || typeof part !== 'object') continue;
    const typed = part as { content_type?: unknown; text?: unknown };
    if (typed.content_type === 'audio_transcription' && role !== 'tool' && typeof typed.text === 'string' && typed.text.trim() !== '') {
      lines.push(typed.text.trim());
    } else if (typed.content_type === 'image_asset_pointer') {
      lines.push(`[imagem ${nextImage()}]`);
    }
  }
  return lines;
}

/**
 * Falas do ramo ativo, uma por bloco `Igor:` / `ChatGPT:`; mensagens seguidas
 * do mesmo falante viram um bloco (a voz chega em muitos pedaços).
 */
export function renderTranscript(conversation: SharedConversation): { text: string; counts: TranscriptCounts } {
  const counts: TranscriptCounts = { messages: 0, omitted: 0, images: 0, chars: 0, truncated: 0 };
  const blocks: { speaker: Speaker; lines: string[] }[] = [];
  const nextImage = () => ++counts.images;

  for (const node of activeBranch(conversation)) {
    const message = node.message;
    if (!message) continue; // raiz
    const lines = messageLines(message, nextImage);
    if (lines.length === 0) {
      counts.omitted += 1;
      continue;
    }
    counts.messages += 1;
    const speaker = SPEAKER[message.author!.role!];
    const last = blocks.at(-1);
    if (last?.speaker === speaker) last.lines.push(...lines);
    else blocks.push({ speaker, lines });
  }

  let rendered = blocks.map((block) => `${block.speaker}: ${block.lines.join('\n')}`);
  let text = rendered.join('\n\n');
  if (text.length > MAX_TRANSCRIPT_CHARS) {
    // Mantém o fim: é onde a conversa chegou.
    let size = text.length;
    while (rendered.length > 1 && size + markerFor(counts.truncated + 1).length + 2 > MAX_TRANSCRIPT_CHARS) {
      size -= rendered[0].length + 2;
      rendered = rendered.slice(1);
      counts.truncated += 1;
    }
    const marker = markerFor(counts.truncated);
    text = `${marker}\n\n${rendered.join('\n\n')}`;
    if (text.length > MAX_TRANSCRIPT_CHARS) text = text.slice(text.length - MAX_TRANSCRIPT_CHARS);
  }
  counts.chars = text.length;
  return { text, counts };
}

function markerFor(dropped: number): string {
  return `[início da conversa omitido: ${dropped} ${dropped === 1 ? 'fala' : 'falas'}]`;
}
