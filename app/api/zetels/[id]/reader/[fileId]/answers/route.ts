import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { openReader, readerNotFound } from '@/lib/reader-http';
import { loadReaderSource } from '@/lib/reader-source';
import { cutText, evaluateAnswer, GRADES } from '@/lib/study-coach';
import { addAnswer, listAnswers, type StudyAnswer } from '@/lib/study-progress-service';
import type { Place } from '@/lib/study-script';
import { loadScript } from '@/lib/study-script-service';

export const runtime = 'nodejs';

const MAX_ANSWER_CHARS = 4_000;
const MAX_PASSAGE_CHARS = 2_000;
const ACTIONS = ['answer', 'self', 'dont_know', 'skip', 'seen', 'correct'] as const;
const FIXED_RESULTS = { dont_know: 'nao_sei', skip: 'pulou', seen: 'visto' } as const;

type Ctx = { params: Promise<{ id: string; fileId: string }> };

// globalThis: o `next dev` recarrega o módulo com avaliações em curso (mesmo padrão de lib/db.ts).
const RUNNING_KEY = Symbol.for('zetel.studyEvaluations');
function running(): Map<string, Promise<StudyAnswer | null>> {
  const g = globalThis as { [RUNNING_KEY]?: Map<string, Promise<StudyAnswer | null>> };
  return (g[RUNNING_KEY] ??= new Map());
}

function parseBody(body: unknown) {
  if (typeof body !== 'object' || body === null) return null;
  const { cueId, attempt, mode = 'texto', ...rest } = body as Record<string, unknown>;
  const action = ACTIONS.find((name) => name === rest.action);
  const grade = GRADES.find((name) => name === rest.result);
  const text = typeof rest.text === 'string' ? rest.text : '';
  if (typeof cueId !== 'string' || !action) return null;
  if (attempt !== 1 && attempt !== 2) return null;
  if (mode !== 'texto' && mode !== 'voz') return null;
  if ((action === 'answer' || action === 'self') && (!text.trim() || text.length > MAX_ANSWER_CHARS)) return null;
  const base: { cueId: string; attempt: 1 | 2; mode: 'texto' | 'voz'; text: string } = { cueId, attempt, mode, text };
  if (action === 'self' || action === 'correct') return grade ? { ...base, action, grade } : null;
  return { ...base, action };
}

/** Parágrafo do trecho. Se passar do teto, fica a parte que chega até o trecho, já lida. */
function passageOf(contentText: string, { start, end }: Place): string {
  const before = contentText.lastIndexOf('\n\n', start);
  const after = contentText.indexOf('\n\n', end);
  const from = Math.max(before === -1 ? 0 : before + 2, end - MAX_PASSAGE_CHARS);
  return cutText(contentText.slice(from, after === -1 ? undefined : after), MAX_PASSAGE_CHARS);
}

/** POST /api/zetels/[id]/reader/[fileId]/answers — `{ cueId, attempt, action, text?, result?, mode? }`. */
export async function POST(request: Request, ctx: Ctx) {
  const reader = await openReader(ctx);
  if (reader instanceof NextResponse) return reader;
  const { db, vaultPath, zetelId, slug, fileId } = reader;

  const invalid = () => NextResponse.json({ error: 'Resposta inválida.' }, { status: 400 });
  const body = parseBody(await request.json().catch(() => null));
  if (!body) return invalid();
  const { cueId, attempt, mode, action, text } = body;

  // Pergunta, conceito, revisão e referência saem do roteiro no vault, nunca do pedido.
  const loaded = await loadReaderSource(db, vaultPath, zetelId, fileId);
  const source = loaded && 'source' in loaded ? loaded.source : null;
  const script = source && loadScript(vaultPath, slug, source);
  const place = script?.status === 'ok' ? script.resolved.cues.find(({ cue }) => cue.id === cueId) : undefined;
  if (!source || script?.status !== 'ok' || !place || place.cue.type === 'visual') {
    return NextResponse.json({ error: 'Item não encontrado no roteiro.' }, { status: 404 });
  }
  const { cue, from } = place;
  if (action !== 'skip' && (action === 'seen') !== (cue.type === 'definition')) return invalid();

  // Daqui até gravar, ou registrar a avaliação em curso, é síncrono: nenhum outro pedido entra no meio.
  if (!db.prepare('SELECT 1 FROM zetel_files WHERE id = ?').get(fileId)) return readerNotFound();

  const reply = (answer: StudyAnswer | null) =>
    NextResponse.json({ answer, reference: cue.type === 'question' ? cue.reference_answer : null });
  const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });
  const latest = (n: 1 | 2) => listAnswers(db, fileId).findLast((a) => a.cueId === cueId && a.attempt === n);
  /** Linha que já vale nesta tentativa; a pulada ainda aceita resposta. */
  const settled = () => {
    const row = latest(attempt);
    return row && (row.result !== 'pulou' || action === 'skip') ? row : null;
  };
  const save = (a: Pick<StudyAnswer, 'result' | 'answer' | 'comment'>) => {
    const saved = addAnswer(db, fileId, { ...a, cueId, conceptId: cue.concept, attempt, mode, revision: script.script.revision });
    logger.info('study answer saved', { zetelId, fileId, answerId: saved.id, action });
    return saved;
  };

  if (action === 'correct') {
    const row = latest(attempt);
    // Pulada ou definição lida: não há resposta para trocar, e a pergunta continua aberta.
    if (!row || row.result === 'pulou' || row.result === 'visto') return conflict('Ainda não há resposta para corrigir.');
    // Clique duplo: o resultado já é o pedido.
    return reply(row.result === body.grade ? row : save({ ...row, result: body.grade }));
  }
  if (attempt === 2 && (latest(1)?.result ?? 'pulou') === 'pulou') {
    return conflict('A primeira tentativa ainda não foi respondida.');
  }
  const existing = settled();
  if (existing) return reply(existing);
  if (action === 'self') return reply(save({ result: body.grade, answer: text, comment: null }));
  if (action !== 'answer') return reply(save({ result: FIXED_RESULTS[action], answer: null, comment: null }));
  if (cue.type !== 'question') return invalid(); // já barrado acima; só estreita o tipo

  const evaluate = async (): Promise<StudyAnswer | null> => {
    try {
      const { result, comment } = await evaluateAnswer({
        prompt: (attempt === 2 && cue.retry_prompt) || cue.prompt,
        expected: cue.expected,
        reference: cue.reference_answer,
        passage: passageOf(source.units.find(({ unit }) => unit === from.unit)!.contentText, from),
        answer: text,
      });
      // Autoavaliação ou "não sei" gravados durante a espera prevalecem.
      return settled() ?? save({ result, answer: text, comment });
    } catch (error) {
      // Só o nome: a mensagem pode trazer conteúdo.
      logger.warn('study answer evaluation failed', { zetelId, fileId, error: (error as Error).name });
      return settled();
    }
  };
  const key = `${fileId}:${cueId}:${attempt}`;
  let evaluation = running().get(key);
  if (!evaluation) {
    evaluation = evaluate().finally(() => running().delete(key));
    running().set(key, evaluation);
  }
  return reply(await evaluation);
}
