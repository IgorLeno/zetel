import { describe, expect, it } from 'vitest';
import { coverage, mergeReadRanges, type ReadRanges } from '@/lib/study-progress-service';

describe('mergeReadRanges', () => {
  it('une trechos sobrepostos e mantém unidades separadas', () => {
    expect(mergeReadRanges({ p1: [[0, 0.3]] }, { p1: [[0.2, 0.5]], p2: [[0, 1]] })).toEqual({ p1: [[0, 0.5]], p2: [[0, 1]] });
  });

  it('ordena, junta vizinhos e absorve trecho contido', () => {
    expect(mergeReadRanges({ p1: [[0.6, 0.8]] }, { p1: [[0, 0.2], [0.2, 0.4], [0.65, 0.7]] }))
      .toEqual({ p1: [[0, 0.4], [0.6, 0.8]] });
  });

  it('linhas seguidas viram um trecho só, mesmo com folga de ponto flutuante', () => {
    let read: ReadRanges = {};
    for (let k = 0; k < 97; k++) read = mergeReadRanges(read, { p1: [[k * (1 / 97) + 1e-12, (k + 1) * (1 / 97)]] });
    expect(read.p1).toHaveLength(1);
    expect(coverage(read, 'p1')).toBeCloseTo(1, 9);
  });

  it('não altera as entradas', () => {
    const a: ReadRanges = { p1: [[0, 0.3]] };
    const b: ReadRanges = { p1: [[0.2, 0.5]] };
    mergeReadRanges(a, b);
    expect([a, b]).toEqual([{ p1: [[0, 0.3]] }, { p1: [[0.2, 0.5]] }]);
  });
});

describe('coverage', () => {
  it('soma os trechos da unidade', () => {
    expect(coverage({ p1: [[0, 0.25], [0.5, 1]] }, 'p1')).toBe(0.75);
    expect(coverage({}, 'p1')).toBe(0);
  });
});
