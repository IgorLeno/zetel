import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DefinitionCard } from '@/components/reader/DefinitionCard';
import { InterruptionWindow } from '@/components/reader/InterruptionWindow';
import { QuestionCard } from '@/components/reader/QuestionCard';
import type { ScriptConcept } from '@/lib/study-script';
import type { AnswerResult, StudyAnswer } from '@/lib/study-progress-service';

// O PostCSS do Next não carrega fora do Next.
vi.mock('katex/dist/katex.min.css', () => ({}));

const html = (element: ReactElement) => renderToStaticMarkup(element);
/** Só o texto visível, sem as marcas. */
const text = (element: ReactElement) => html(element).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

const concept: ScriptConcept = {
  id: 'entalpia', name: 'Entalpia', aliases: [],
  definitions: [
    { origin: 'ia', short: 'CURTA DA IA', long: 'LONGA DA IA' },
    { origin: 'fonte', short: 'CURTA DA FONTE', at: { page: 43, quote: 'trecho qualquer' } },
  ],
};
const row = (result: AnswerResult): StudyAnswer => ({
  id: 1, cueId: 'q1', conceptId: 'entalpia', attempt: 1, result, answer: 'MINHA RESPOSTA', comment: 'COMENTARIO',
});

const question = (props: Partial<Parameters<typeof QuestionCard>[0]> = {}) => createElement(QuestionCard, {
  prompt: 'Por que a pressão importa?', returning: false, row: null, concept, placeOf: () => 'página 43',
  draft: '', onDraft: noop, send: () => new Promise<never>(() => {}), onSkip: noop, onClose: noop, onContinue: noop,
  actions: null, ...props,
});
const definition = (props: Partial<Parameters<typeof DefinitionCard>[0]> = {}) => createElement(DefinitionCard, {
  concept, placeOf: () => 'página 43', seen: false, onSkip: noop, onContinue: noop, actions: null, ...props,
});

/** O diálogo tem o nome do elemento que o `aria-labelledby` aponta. */
function dialogName(markup: string): string | undefined {
  const tag = markup.match(/<div[^>]*role="dialog"[^>]*>/)![0];
  const id = tag.match(/aria-labelledby="([^"]+)"/)![1];
  return markup.match(new RegExp(`id="${id}"[^>]*>([^<]+)<`))?.[1];
}

describe('InterruptionWindow', () => {
  it('é um diálogo com nome que não prende o resto da tela', () => {
    const markup = html(createElement(InterruptionWindow, {
      title: 'Retomar', icon: null, dirty: false, onSkip: noop, children: 'conteúdo',
    }));
    expect(dialogName(markup)).toBe('Retomar');
    expect(markup).toContain('aria-modal="false"');
    expect(markup).toContain('Pular');
    expect(markup).not.toContain('Descartar');
  });
});

describe('QuestionCard', () => {
  it('antes da resposta mostra só a pergunta: nem conceito, nem definição, nem autoavaliação', () => {
    const markup = html(question({ draft: 'começo' }));
    expect(dialogName(markup)).toBe('Pergunta');
    expect(markup).toContain('começo');
    const shown = text(question());
    for (const label of ['Por que a pressão importa?', 'Responder', 'Não sei', 'Pular']) expect(shown).toContain(label);
    for (const hidden of ['Entalpia', 'CURTA', 'referência', 'Acertei', 'Errei', 'Continuar']) expect(shown).not.toContain(hidden);
  });

  it.each([['acertou', 'Acertou'], ['parcial', 'Em parte'], ['errou', 'Errou'], ['nao_sei', 'Não sei']] as const)(
    'resultado %s aparece com palavra, em role="status"',
    (result, word) => {
      const markup = html(question({ row: row(result) }));
      expect(markup.match(/role="status".*?<\/div><\/div>/)![0]).toContain(word);
      const shown = text(question({ row: row(result) }));
      for (const label of ['MINHA RESPOSTA', 'Sua', 'COMENTARIO', 'CURTA DA FONTE', 'Continuar']) expect(shown).toContain(label);
      expect(shown).not.toContain('Responder');
    },
  );

  it('trocar o resultado oferece só os outros dois, e nunca para "não sei"', () => {
    const shown = text(question({ row: row('acertou') }));
    expect(shown).toMatch(/Em parte.*Errei/);
    expect(shown).not.toContain('Acertei');
    expect(text(question({ row: row('nao_sei') }))).not.toMatch(/Acertei|Em parte|Errei/);
  });

  it('pulada volta como pergunta', () => {
    expect(text(question({ row: row('pulou') }))).toContain('Responder');
  });
});

describe('DefinitionCard', () => {
  it('mostra a da fonte primeiro, com selo e lugar, e alterna por botões', () => {
    const markup = html(definition());
    expect(dialogName(markup)).toBe('Definição');
    const shown = text(definition());
    for (const label of ['Entalpia', 'CURTA DA FONTE', 'página 43', 'Da fonte', 'Da IA']) expect(shown).toContain(label);
    expect(shown).not.toContain('CURTA DA IA');
    expect(shown).not.toContain('Ver definição longa');
    expect(markup.match(/aria-pressed="(true|false)"/g)).toEqual(['aria-pressed="true"', 'aria-pressed="false"']);
  });

  it('uma definição só: selo sem botão de alternar; a longa só quando existe', () => {
    const only = { ...concept, definitions: [concept.definitions[0]] };
    const markup = html(definition({ concept: only }));
    expect(markup).not.toContain('aria-pressed');
    expect(markup).toContain('Da IA');
    expect(markup).toContain('Ver definição longa');
    expect(markup).not.toContain('LONGA DA IA');
  });
});
