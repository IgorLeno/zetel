import { describe, expect, it } from 'vitest';
import { activeVisual, locateCues, type ClientCue } from '@/lib/reader-cues';
import type { ReaderLine } from '@/types/study-reader';

const lines = (...texts: string[]): ReaderLine[] => {
  let wordStart = 0;
  return texts.map((text, i) => {
    const words = text.split(' ').length;
    const line = { box: { top: i * 20, left: 0, width: 100, height: 20 }, text, words, wordStart, para: i === 0 };
    wordStart += words;
    return line;
  });
};
type Place = { unit: string; quote: string; occurrence?: number };
const visual = (id: string, start: Place, end?: Place): ClientCue => ({
  id, type: 'visual', kind: 'image', asset: 'imagens/a.png', alt: 'a', purpose: 'p',
  start: { anchor: start.unit, quote: start.quote },
  unit: start.unit, quote: start.quote, occurrence: start.occurrence,
  endUnit: end?.unit ?? null, endQuote: end?.quote ?? null, endOccurrence: end?.occurrence,
});
const definition = (id: string, at: Place): ClientCue => ({
  id, type: 'definition', level: 'normal', concept: 'c', at: { anchor: at.unit, quote: at.quote },
  unit: at.unit, quote: at.quote, occurrence: at.occurrence, endUnit: null, endQuote: null,
});

const PAGE = lines(
  'O calor flui sempre do',
  'quente para o frio, e a entro-',
  'pia cresce no processo todo.',
  'O calor flui de novo aqui.',
  'Fim da página dois.',
);
const at = (quote: string, occurrence?: number): Place => ({ unit: 'p2', quote, occurrence });

describe('locateCues', () => {
  it('converte o trecho em linhas, inclusive partido por hífen e na segunda ocorrência', () => {
    const cues = [
      visual('v1', at('quente para o frio'), at('a entropia cresce')),
      definition('d1', at('sempre do quente para')),
      visual('v2', at('O calor flui', 2)),
    ];
    expect(locateCues(cues, 'p2', PAGE)).toEqual({
      located: [
        { id: 'v1', startLine: 1, endLine: 2 },
        { id: 'd1', startLine: 0, endLine: 1 }, // interrupção: a linha em que o trecho termina
        { id: 'v2', startLine: 3, endLine: null },
      ],
      lost: [],
    });
  });

  it('ignora itens de outras unidades e usa null no lado que está em outra', () => {
    const cues = [
      visual('fora', { unit: 'p1', quote: 'O calor flui' }),
      visual('chega', { unit: 'p1', quote: 'não está aqui' }, at('do quente')),
      visual('sai', at('Fim da página'), { unit: 'p3', quote: 'não está aqui' }),
    ];
    expect(locateCues(cues, 'p2', PAGE)).toEqual({
      located: [{ id: 'chega', startLine: null, endLine: 1 }, { id: 'sai', startLine: 4, endLine: null }],
      lost: [],
    });
  });

  it('começo ou fim que a tela não acha vai para os perdidos', () => {
    const cues = [
      visual('a', at('trecho inexistente')),
      visual('b', at('O calor flui'), at('trecho inexistente')),
      definition('c', at('O calor flui', 3)),
    ];
    expect(locateCues(cues, 'p2', PAGE)).toEqual({ located: [], lost: ['a', 'b', 'c'] });
    expect(locateCues(cues, 'p2', []).lost).toEqual(['a', 'b', 'c']);
  });
});

describe('activeVisual', () => {
  const ORDER = ['p1', 'p2', 'p3'];
  const active = (cues: ClientCue[], unit: string, k: number, page = PAGE) =>
    activeVisual(cues, ORDER, unit, locateCues(cues, unit, page).located, k);
  const each = (cues: ClientCue[], unit = 'p2') => PAGE.map((_, k) => active(cues, unit, k));

  it('entra na linha do início e sai na seguinte à do fim', () => {
    expect(each([visual('v', at('quente para o frio'), at('a entropia cresce'))])).toEqual([null, 'v', 'v', null, null]);
  });

  it('sem fim, fica até o próximo visual, que não ressuscita o anterior ao terminar', () => {
    const cues = [visual('v1', at('O calor flui')), visual('v2', at('pia cresce no'), at('processo todo'))];
    expect(each(cues)).toEqual(['v1', 'v1', 'v2', null, null]);
  });

  it('na linha em que um termina e outro começa, vale o que começa', () => {
    const cues = [visual('v1', at('O calor flui'), at('quente para')), visual('v2', at('para o frio'))];
    expect(each(cues)).toEqual(['v1', 'v2', 'v2', 'v2', 'v2']);
  });

  it('começa em unidade anterior', () => {
    const start = { unit: 'p1', quote: 'começo antes' };
    expect(each([visual('v', start, at('quente para'))])).toEqual(['v', 'v', null, null, null]);
    expect(each([visual('v', start)])).toEqual(['v', 'v', 'v', 'v', 'v']);
    expect(each([visual('v', start, { unit: 'p3', quote: 'fim depois' })])).toEqual(['v', 'v', 'v', 'v', 'v']);
  });

  it('termina em unidade posterior', () => {
    expect(each([visual('v', at('O calor flui', 2), { unit: 'p3', quote: 'fim depois' })])).toEqual([null, null, null, 'v', 'v']);
  });

  it('fora do intervalo de unidades, nada; o último da unidade anterior continua', () => {
    const cues = [visual('v1', { unit: 'p1', quote: 'um' }), visual('v2', { unit: 'p1', quote: 'dois' })];
    expect(active(cues, 'p2', 0)).toBe('v2');
    expect(active([visual('v', at('O calor flui'), at('Fim da página'))], 'p1', 0)).toBeNull();
    expect(active([visual('v', at('O calor flui'), at('Fim da página'))], 'p3', 0)).toBeNull();
  });

  it('página sem texto mantém o que vinha de antes; item perdido não aparece', () => {
    expect(active([visual('v', { unit: 'p1', quote: 'um' })], 'p2', 0, [])).toBe('v');
    expect(each([visual('v', at('O calor flui'), at('trecho inexistente'))])).toEqual([null, null, null, null, null]);
    expect(active([definition('d', at('O calor flui'))], 'p2', 0)).toBeNull();
  });
});
