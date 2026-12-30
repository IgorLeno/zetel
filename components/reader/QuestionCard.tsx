'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { AnswerResult, StudyAnswer } from '@/lib/study-progress-service';
import type { ScriptConcept } from '@/lib/study-script';
import { MathText } from '@/components/MathText';
import { PartnerOrb } from '@/components/PartnerOrb';
import { Definitions, type PlaceOf } from './DefinitionCard';
import type { AnswerAction, AnswerReply } from './hooks/useStudyAnswers';
import { Icon, ICONS } from './icons';
import { InterruptionWindow, Seal } from './InterruptionWindow';

/** Teto da rota. */
const MAX_ANSWER_CHARS = 4000;
const GRADES = [['acertou', 'Acertei'], ['parcial', 'Em parte'], ['errou', 'Errei']] as const;
export type Grade = (typeof GRADES)[number][0];
const WORDS: Partial<Record<AnswerResult, string>> = { acertou: 'Acertou', parcial: 'Em parte', errou: 'Errou', nao_sei: 'Não sei' };

/** Pergunta, avaliação e definição. A referência só chega do servidor depois de responder. */
export function QuestionCard({ prompt, returning, row, concept, placeOf, draft, onDraft, send, onSkip, onClose, onContinue, actions }: {
  prompt: string;
  /** Segunda vez que o conceito é perguntado. */
  returning: boolean;
  /** O que já valia ao abrir. */
  row: StudyAnswer | null;
  concept: ScriptConcept;
  placeOf: PlaceOf;
  draft: string;
  onDraft(text: string): void;
  /** Lança com a mensagem para a tela. */
  send(action: AnswerAction, extra?: { text?: string; result?: Grade }): Promise<AnswerReply>;
  onSkip(): void;
  /** Fecha sem gravar nada. */
  onClose(): void;
  onContinue(): void;
  actions: ReactNode;
}) {
  const promptId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState(draft);
  const [reply, setReply] = useState<AnswerReply | null>(null);
  const [sending, setSending] = useState<AnswerAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const settled = reply?.answer ?? (row && row.result !== 'pulou' ? row : null);
  const selfGrading = reply !== null && !settled;
  const own = settled ? settled.answer : text;

  async function run(action: AnswerAction, extra?: { text?: string; result?: Grade }) {
    if (sending) return;
    setSending(action);
    setError(null);
    // O botão acionado vai ser desligado ou sumir: o teclado fica na janela.
    const dialog = bodyRef.current?.closest<HTMLElement>('[role="dialog"]');
    if (dialog?.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    try {
      setReply(await send(action, extra));
    } catch (e) {
      setError(action === 'skip' ? 'Não consegui trazer a resposta de referência agora.' : (e as Error).message);
    } finally {
      setSending(null);
    }
  }
  function submit() {
    if (text.trim()) void run('answer', { text });
    else bodyRef.current?.querySelector('textarea')?.focus();
  }

  // Reaberta: pular um item respondido devolve a referência sem gravar.
  const fetchReference = useRef(() => void run('skip'));
  useEffect(() => {
    if (row && row.result !== 'pulou') fetchReference.current();
  }, [row]);

  // Resultado novo começa do alto e deixa Enter pronto para seguir, sem tirar o foco de fora da janela.
  const done = settled !== null;
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    if (done && bodyRef.current?.closest('[role="dialog"]')?.contains(document.activeElement)) {
      nextRef.current?.focus({ preventScroll: true });
    }
  }, [done, selfGrading]);

  // Ao se avaliar, quem estuda compara a sua com a referência; depois do resultado, ela vai para o fim.
  const ownPart = own && (
    <section className="iw-part">
      <h3>O que você escreveu <Seal origin="sua" /></h3>
      <p>{own}</p>
    </section>
  );
  const failed = error && <p className="iw-error" role="alert">{error}</p>;
  const grades = (current?: AnswerResult) => GRADES.filter(([result]) => result !== current);
  return (
    <InterruptionWindow
      title={returning ? 'De volta a esta ideia' : 'Pergunta'}
      icon={<Icon d={returning ? ICONS.again : ICONS.question} />}
      // Já enviada não se perde ao fechar: o rascunho volta pelo marcador se a avaliação falhar.
      dirty={!settled && sending !== 'answer' && text.trim() !== ''}
      onSkip={settled || sending ? onClose : onSkip}
      skipLabel={settled || sending ? 'Fechar' : undefined}
    >
      <div ref={bodyRef} className="iw-body">
        <p id={promptId} className={`iw-prompt${settled || selfGrading ? ' iw-prompt--done' : prompt.length > 160 ? ' iw-prompt--long' : ''}`}>
          <MathText text={prompt} />
        </p>
        {!settled && !selfGrading && (
          <textarea className="iw-answer" rows={3} value={text} maxLength={MAX_ANSWER_CHARS} readOnly={sending !== null}
            aria-labelledby={promptId} placeholder="Explique com as suas palavras"
            onChange={(e) => { setText(e.target.value); onDraft(e.target.value); }}
            onKeyDown={(e) => {
              // Como no chat: Enter envia, Shift+Enter quebra a linha.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (!e.repeat) submit();
            }} />
        )}
        <div role="status">
          {sending === 'answer' && <p className="iw-thinking"><PartnerOrb state="thinking" size={22} />Lendo sua resposta…</p>}
          {settled && (
            <div className={`iw-verdict iw-verdict--${settled.result}`}>
              <strong><span className="iw-mark"><Icon d={ICONS[settled.result as Grade | 'nao_sei']} /></span>{WORDS[settled.result]}</strong>
              {settled.comment && <p><MathText text={settled.comment} /></p>}
              {settled.result === 'nao_sei' && <p>Tudo bem. Agora é a hora de ver.</p>}
            </div>
          )}
          {selfGrading && <p className="iw-self">Não consegui avaliar agora. Compare com a referência e marque como você foi.</p>}
        </div>
        {settled && settled.result !== 'nao_sei' && (
          <div className="iw-regrade" role="group" aria-label="Trocar o resultado">
            <span>Discorda? Marque</span>
            {grades(settled.result).map(([result, label]) => (
              <button key={result} type="button" disabled={sending !== null} onClick={() => void run('correct', { result })}>{label}</button>
            ))}
          </div>
        )}
        {selfGrading && ownPart}
        {reply?.reference && (
          <section className="iw-part">
            <h3>Resposta de referência <Seal origin="ia" /></h3>
            <p><MathText text={reply.reference} /></p>
          </section>
        )}
        {(settled || selfGrading) && (
          <section className="iw-part">
            <h3>{concept.name}</h3>
            <Definitions definitions={concept.definitions} placeOf={placeOf} />
          </section>
        )}
        {settled && ownPart}
      </div>
      <footer className="iw-foot">
        {failed}
        {settled ? (
          <>
            <button ref={nextRef} type="button" className="btn primary" onClick={onContinue}>Continuar</button>
            {actions}
          </>
        ) : selfGrading ? (
          GRADES.map(([result, label]) => (
            <button key={result} type="button" className={`btn iw-grade iw-grade--${result}`} disabled={sending !== null}
              onClick={() => void run('self', { text, result })}><Icon d={ICONS[result]} />{label}</button>
          ))
        ) : (
          <>
            <button type="button" className="btn primary" disabled={sending !== null} onClick={submit}>
              {error ? 'Tentar de novo' : 'Responder'}
            </button>
            {/* Com texto começado, "Não sei" o descartaria sem perguntar. */}
            <button type="button" className="btn" disabled={sending !== null || text.trim() !== ''} onClick={() => void run('dont_know')}>Não sei</button>
          </>
        )}
      </footer>
    </InterruptionWindow>
  );
}
