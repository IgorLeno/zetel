import { describe, expect, it } from 'vitest';
import { bandLines, lineAtWord, lineSeconds, paragraphAt, scrollPlacement } from '@/lib/reader-core';
import type { ReaderLine } from '@/types/study-reader';

function line(o: Partial<ReaderLine> = {}): ReaderLine {
  return { box: { top: 0, left: 0, width: 100, height: 20 }, text: 'x', words: 1, wordStart: 0, para: false, ...o };
}

describe('lineSeconds', () => {
  it('é proporcional às palavras, com pausa antes de parágrafo e mínimos', () => {
    expect(lineSeconds(line({ words: 10 }), line({ para: false }), 200)).toBe(3);
    expect(lineSeconds(line({ words: 10 }), line({ para: true }), 200)).toBe(3.45);
    expect(lineSeconds(line({ words: 1 }), null, 300)).toBe(0.6);
    expect(lineSeconds(line({ words: 1, atomic: true }), null, 300)).toBe(4);
    expect(lineSeconds(line({ words: 0 }), null, 300)).toBe(0.6);
  });
});

describe('bandLines', () => {
  it('centra a faixa, com a linha a mais à frente, presa à unidade', () => {
    expect(bandLines(8, 2, 1)).toEqual([2]);
    expect(bandLines(8, 2, 4)).toEqual([1, 2, 3, 4]);
    expect(bandLines(8, 2, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(bandLines(5, 4, 3)).toEqual([3, 4]);
    expect(bandLines(8, 0, 3)).toEqual([0, 1]);
  });

  it('não devolve índice inexistente', () => {
    expect(bandLines(0, 0, 3)).toEqual([]);
    expect(bandLines(3, 9, 3)).toEqual([]);
  });
});

describe('scrollPlacement', () => {
  const base = { mode: 'zone', every: 5, linesSinceScroll: 1, kind: 'step', pageChanged: false, viewH: 1000 } as const;

  it('zona: parada no meio, rola ao sair', () => {
    expect(scrollPlacement({ ...base, markTop: 400, markBottom: 430 })).toBeNull();
    expect(scrollPlacement({ ...base, markTop: 790, markBottom: 820 })).toBe(0.2);
    expect(scrollPlacement({ ...base, markTop: 20, markBottom: 50 })).toBe(0.2);
  });

  it('a cada N linhas, manual, salto e página nova', () => {
    expect(scrollPlacement({ ...base, mode: 'every', linesSinceScroll: 4, markTop: 400, markBottom: 430 })).toBeNull();
    expect(scrollPlacement({ ...base, mode: 'every', linesSinceScroll: 5, markTop: 400, markBottom: 430 })).toBe(0.3);
    expect(scrollPlacement({ ...base, mode: 'manual', linesSinceScroll: 99, markTop: 400, markBottom: 430 })).toBeNull();
    expect(scrollPlacement({ ...base, mode: 'manual', markTop: 1010, markBottom: 1040 })).toBe(0.2);
    expect(scrollPlacement({ ...base, kind: 'jump', markTop: 400, markBottom: 430 })).toBe(0.2);
    expect(scrollPlacement({ ...base, pageChanged: true, markTop: 400, markBottom: 430 })).toBe(0.2);
  });
});

describe('lineAtWord', () => {
  const lines = [0, 8, 15].map((wordStart) => line({ wordStart }));

  it('acha a linha que contém a palavra', () => {
    expect(lineAtWord(lines, 0)).toBe(0);
    expect(lineAtWord(lines, 14)).toBe(1);
    expect(lineAtWord(lines, 999)).toBe(2);
    expect(lineAtWord(lines, -1)).toBe(0);
    expect(lineAtWord([], 3)).toBe(0);
  });
});

describe('paragraphAt', () => {
  const lines = [
    line({ text: 'um', para: true }),
    line({ text: 'dois' }),
    line({ text: 'três', para: true }),
    line({ text: 'quatro' }),
  ];

  it('devolve o parágrafo de k, cortado em maxChars', () => {
    expect(paragraphAt(lines, 1, 100)).toBe('um dois');
    expect(paragraphAt(lines, 2, 100)).toBe('três quatro');
    expect(paragraphAt(lines, 3, 6)).toBe('três q');
    expect(paragraphAt(lines, 9, 100)).toBe('');
    expect(paragraphAt([], 0, 100)).toBe('');
  });
});
