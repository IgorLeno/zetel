import { useState } from 'react';
import type { StudyAnswer } from '@/lib/study-progress-service';

export type AnswerAction = 'answer' | 'self' | 'dont_know' | 'skip' | 'seen' | 'correct';
export interface AnswerReply {
  /** `null`: a parceira não conseguiu avaliar. */
  answer: StudyAnswer | null;
  reference: string | null;
}

/** Respostas do material: as guardadas no servidor e as que chegam durante a leitura. */
export function useStudyAnswers(url: string, onGone: (cueId: string) => void) {
  const [answers, setAnswers] = useState<StudyAnswer[]>([]);

  /** Lança com a mensagem para a tela. */
  async function send(body: { cueId: string; attempt: 1 | 2; action: AnswerAction; text?: string; result?: string }): Promise<AnswerReply> {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true, // recarregar logo depois de Continuar não perde o registro
      });
    } catch {
      throw new Error('Sem conexão com o Zetel. Nada do que você escreveu se perdeu.');
    }
    // Um 500 do servidor pode vir sem corpo JSON.
    const data = await res.json().catch(() => null);
    if (res.status === 404) {
      onGone(body.cueId);
      throw new Error('Este item saiu do roteiro. Copie o que quiser guardar e feche a janela.');
    }
    if (res.status === 409 && data?.error) throw new Error(data.error);
    if (!res.ok || data?.answer === undefined) throw new Error('Não consegui guardar agora. Nada do que você escreveu se perdeu.');
    const { answer, reference } = data as AnswerReply;
    // Em ordem de gravação, como no servidor; reabrir devolve uma linha que já está aqui.
    if (answer) setAnswers((now) => [...now.filter(({ id }) => id !== answer.id), answer].sort((a, b) => a.id - b.id));
    return { answer, reference };
  }

  return { answers, setAnswers, send };
}
