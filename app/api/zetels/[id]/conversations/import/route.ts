import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  ConversationImportError,
  importSharedConversation,
  type ConversationImportCode,
} from '@/lib/conversation-import-service';
import { logger } from '@/lib/logger';
import { requireSameOriginJson } from '@/lib/request-guard';
import { getSetting } from '@/lib/settings';

export const runtime = 'nodejs'; // fs, better-sqlite3 e fetch de servidor

const NO_VAULT = 'Caminho do vault não configurado. Configure-o em Configurações.';

const FAILURES: Record<ConversationImportCode, { status: number; error: string }> = {
  invalid_link: { status: 400, error: 'Cole um link de compartilhamento do ChatGPT (chatgpt.com/share/…).' },
  private_link: { status: 400, error: 'Esse é o link privado da conversa. No ChatGPT, use Compartilhar e cole o link gerado.' },
  zetel_not_found: { status: 404, error: 'Zetel não encontrado.' },
  not_found: { status: 404, error: 'Compartilhamento não encontrado. Ele foi apagado no ChatGPT?' },
  no_api_key: { status: 409, error: 'Chave OpenRouter não configurada.' },
  busy: { status: 409, error: 'Essa conversa já está sendo importada.' },
  empty_conversation: { status: 422, error: 'A conversa compartilhada não tem falas para importar.' },
  fetch_failed: { status: 502, error: 'Não foi possível buscar a conversa no ChatGPT.' },
  distill_failed: { status: 502, error: 'A IA não conseguiu resumir a conversa no formato do relatório. Tente de novo.' },
};

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/zetels/[id]/conversations/import `{ link }` (SPEC-021). Busca a
 * conversa compartilhada, destila o Relatório Zetel e importa. Grava no vault
 * e chama serviços externos, então repete a guarda same-origin (SPEC-017).
 * O host buscado é fixo no servidor; do cliente só vem o link, validado.
 */
export async function POST(request: Request, { params }: Ctx) {
  const rejected = requireSameOriginJson(request);
  if (rejected) return rejected;
  const { id } = await params;

  const vaultPath = getSetting('vault_path');
  if (!vaultPath) return NextResponse.json({ error: NO_VAULT }, { status: 400 });

  let link: unknown;
  try {
    ({ link } = (await request.json()) as { link?: unknown });
  } catch {
    link = undefined;
  }
  if (typeof link !== 'string') return failure('invalid_link');

  try {
    return NextResponse.json(await importSharedConversation(getDb(), vaultPath, id, link));
  } catch (err) {
    if (err instanceof ConversationImportError) return failure(err.code);
    // Mensagem de fs/SQLite pode trazer caminho: só o código vai ao log.
    logger.error('chatgpt conversation import failed', {
      id,
      code: (err as NodeJS.ErrnoException).code ?? 'unknown',
    });
    return NextResponse.json({ error: 'Falha ao importar a conversa.' }, { status: 500 });
  }
}

function failure(reason: ConversationImportCode) {
  const { status, error } = FAILURES[reason];
  return NextResponse.json({ reason, error }, { status });
}
