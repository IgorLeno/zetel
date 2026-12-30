import { describe, expect, it } from 'vitest';
import type { ClientCue, LocatedCue } from '@/lib/reader-cues';
import { dueCues, openConcepts, pendingRetry } from '@/lib/study-flow';
import type { AnswerResult, StudyAnswer } from '@/lib/study-progress-service';
import type { Level } from '@/lib/study-script';

const place = { unit: 'p1', quote: 'trecho qualquer', endUnit: null, endQuote: null };
const at = { page: 1, quote: 'trecho qualquer' };
const question = (id: string, level: Level = 'essencial'): ClientCue => ({
  id, type: 'question', at, level, concept: 'c', prompt: 'P?', ...place,
});
const visual: ClientCue = {
  id: 'v1', type: 'visual', start: at, kind: 'image', asset: 'imagens/a.png', alt: 'a', purpose: 'p', ...place,
};
const on = (line: number | null, ...ids: string[]): LocatedCue[] =>
  ids.map((id) => ({ id, startLine: line, endLine: line }));

/** `cue:conceito:tentativa:resultado`, com ids em sequência. */
const answers = (...rows: string[]): StudyAnswer[] =>
  rows.map((row, i) => {
    const [cueId, conceptId, attempt, result] = row.split(':');
    return {
      id: i + 1, cueId, conceptId, attempt: Number(attempt) as 1 | 2,
      result: result as AnswerResult, answer: null, comment: null,
    };
  });

describe('dueCues', () => {
  const none = new Set<string>();

  it('filtra o nível nas três densidades', () => {
    const cues = [question('e', 'essencial'), question('n', 'normal'), question('x', 'extra')];
    const located = on(2, 'e', 'n', 'x');
    expect(dueCues(cues, located, 2, 'menos', none)).toEqual(['e']);
    expect(dueCues(cues, located, 2, 'normal', none)).toEqual(['e', 'n']);
    expect(dueCues(cues, located, 2, 'mais', none)).toEqual(['e', 'n', 'x']);
  });

  it('só a linha em que o trecho termina, na ordem do arquivo, sem visuais', () => {
    const cues = [visual, question('b'), question('a'), question('fora'), question('sem-lugar')];
    const located = [...on(3, 'a', 'b', 'v1'), ...on(4, 'fora'), ...on(null, 'sem-lugar')];
    expect(dueCues(cues, located, 3, 'mais', none)).toEqual(['b', 'a']);
    expect(dueCues(cues, located, 2, 'mais', none)).toEqual([]);
  });

  it('item já respondido não volta', () => {
    expect(dueCues([question('a'), question('b')], on(1, 'a', 'b'), 1, 'mais', new Set(['a']))).toEqual(['b']);
  });
});

describe('openConcepts', () => {
  it('vale a resposta mais recente do conceito, ignorando visto e pulou', () => {
    expect(openConcepts(answers(
      'q1:a:1:errou', 'q2:b:1:parcial', 'q3:c:1:nao_sei', 'q4:d:1:acertou', 'q5:e:1:pulou', 'd1:f:1:visto',
      'd2:a:1:visto', 'q6:b:1:pulou', 'q7:c:1:acertou',
    ))).toEqual([{ conceptId: 'a', cueId: 'q1' }, { conceptId: 'b', cueId: 'q2' }]);
  });

  it('trocar o resultado para acertou fecha o conceito', () => {
    expect(openConcepts(answers('q1:a:1:errou', 'q1:a:1:acertou'))).toEqual([]);
  });
});

describe('pendingRetry', () => {
  it('volta só depois de duas outras interrupções', () => {
    const rows = ['q1:a:1:errou', 'q2:b:1:acertou', 'd1:c:1:visto'];
    expect(pendingRetry(answers(...rows.slice(0, 1)), false)).toBeNull();
    expect(pendingRetry(answers(...rows.slice(0, 2)), false)).toBeNull();
    expect(pendingRetry(answers(...rows), false)).toBe('q1');
  });

  it('não conta duas vezes o mesmo item, a volta de outro conceito nem a troca de um resultado antigo', () => {
    expect(pendingRetry(answers('q1:a:1:errou', 'q2:b:1:errou', 'q2:b:1:acertou'), false)).toBeNull();
    expect(pendingRetry(answers('q1:a:1:errou', 'q2:b:1:acertou', 'q0:z:2:acertou'), false)).toBeNull();
    expect(pendingRetry(answers('q0:z:1:errou', 'q1:a:1:errou', 'q0:z:1:acertou', 'q2:b:1:acertou'), false)).toBeNull();
  });

  it('no fim do material volta sem espera, o primeiro em aberto antes', () => {
    expect(pendingRetry(answers('q1:a:1:acertou', 'q2:b:1:nao_sei', 'q3:c:1:errou'), true)).toBe('q2');
    expect(pendingRetry([], true)).toBeNull();
  });

  it('volta uma vez só, mesmo se a volta foi errada, pulada ou a primeira resposta mudou depois', () => {
    for (const later of ['q1:a:2:errou', 'q1:a:2:pulou']) {
      expect(pendingRetry(answers('q1:a:1:errou', later), true), later).toBeNull();
      expect(pendingRetry(answers('q1:a:1:errou', later, 'q1:a:1:parcial'), true), later).toBeNull();
    }
  });

  it('um conceito que ainda espera não segura o próximo', () => {
    expect(pendingRetry(answers('q1:a:1:errou', 'q1:a:2:errou', 'q2:b:1:errou', 'q3:c:1:acertou', 'q4:d:1:acertou'), false)).toBe('q2');
  });

  it('pergunta que saiu do roteiro não volta nem segura as outras, e a resposta dela ainda conta', () => {
    const without = (gone: string) => (id: string) => id !== gone;
    expect(pendingRetry(answers('q1:a:1:errou', 'q2:b:1:errou'), true, without('q1'))).toBe('q2');
    expect(pendingRetry(answers('q1:a:1:errou', 'q9:a:1:acertou'), true, without('q9'))).toBeNull();
    expect(pendingRetry(answers('q9:a:1:errou', 'q9:a:2:errou', 'q1:a:1:errou'), true, without('q9'))).toBeNull();
  });

  it('trocar para acertou cancela a volta', () => {
    expect(pendingRetry(answers('q1:a:1:errou', 'q1:a:1:acertou'), true)).toBeNull();
  });
});
