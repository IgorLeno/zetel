import { describe, expect, it } from 'vitest';
import { groupPdfItems, groupWords, type MeasuredWord, type PdfItem } from '@/lib/reader-lines';

const box = (top: number, left = 0, height = 10, width = 10) => ({ top, left, width, height });
const word = (text: string, top: number, o: Partial<MeasuredWord> = {}): MeasuredWord =>
  ({ text, box: box(top), block: 0, ...o });
const item = (str: string, top: number, o: Partial<PdfItem> = {}): PdfItem =>
  ({ str, box: box(top), hasEOL: true, ...o });

describe('groupWords', () => {
  it('junta por sobreposição vertical de ao menos 50% da menor altura', () => {
    const [line, ...rest] = groupWords([word('a', 0), word('b', 5, { box: box(5, 20) })]);
    expect(rest).toEqual([]);
    expect(line).toMatchObject({ text: 'a b', words: 2, box: { top: 0, left: 0, width: 30, height: 15 } });
    expect(groupWords([word('a', 0), word('b', 6)])).toHaveLength(2);
  });

  it('alturas diferentes na mesma linha: metade da menor basta', () => {
    const tall = word('x', 0, { box: box(0, 0, 20) });
    const small = (top: number) => word('2', top, { box: box(top, 12, 6) });
    const [line, ...rest] = groupWords([tall, small(17)]); // sobrepõe 3 de 6
    expect(rest).toEqual([]);
    expect(line).toMatchObject({ text: 'x 2', box: { top: 0, height: 23 } });
    expect(groupWords([small(17), tall])).toHaveLength(1);
    expect(groupWords([tall, small(18)])).toHaveLength(2); // sobrepõe 2 de 6
  });

  it('separa blocos, abre parágrafo por bloco e acumula wordStart', () => {
    const lines = groupWords([
      word('a', 0), word('b', 0), word('c', 0),
      word('d', 0, { block: 1 }), word('e', 0, { block: 1 }), word('f', 0, { block: 1 }), word('g', 0, { block: 1 }),
      word('h', 20, { block: 1 }),
    ]);
    expect(lines.map((l) => [l.text, l.wordStart, l.para])).toEqual([
      ['a b c', 0, true], ['d e f g', 3, true], ['h', 7, false],
    ]);
  });

  it('palavra atômica vira linha própria', () => {
    const lines = groupWords([word('a', 0), word('E = mc²', 0, { atomic: true }), word('b', 0)]);
    expect(lines.map((l) => [l.text, l.words, l.atomic ?? false])).toEqual([
      ['a', 1, false], ['E = mc²', 1, true], ['b', 1, false],
    ]);
    expect(groupWords([])).toEqual([]);
  });
});

describe('groupPdfItems', () => {
  it('hasEOL fecha a linha e itens vazios não contam palavra', () => {
    const lines = groupPdfItems([
      item('Olá', 0, { hasEOL: false }),
      item(' ', 0, { hasEOL: false }),
      item('mundo bom', 0, { hasEOL: false }),
      item('', 0, { box: box(0, 0, 0, 0) }),
      item('  ', 12),
      item('fim', 24, { hasEOL: false }),
    ]);
    expect(lines.map((l) => [l.text, l.words, l.wordStart])).toEqual([['Olá mundo bom', 3, 0], ['fim', 1, 3]]);
    expect(lines[0].box).toEqual(box(0));
    expect(groupPdfItems([])).toEqual([]);
  });

  it('palavra partida em vários itens conta uma vez', () => {
    const lines = groupPdfItems([
      item('A en', 0, { hasEOL: false }),
      item('tro', 0, { hasEOL: false, box: box(0, 10) }),
      item('pia cresce', 0, { box: box(0, 20) }),
      item('fim', 12),
    ]);
    expect(lines.map((l) => [l.text, l.words, l.wordStart])).toEqual([['A entropia cresce', 3, 0], ['fim', 1, 3]]);
    expect(lines[0].box).toEqual(box(0, 0, 10, 30));
  });

  it('abre parágrafo na primeira linha, no salto vertical e no recuo', () => {
    const lines = groupPdfItems([
      item('a', 0),
      item('b', 12),
      item('c', 24),
      item('d', 42), // avanço 18 = 1,5 × mediana: não passa
      item('e', 61), // avanço 19: passa
      item('f', 73, { box: box(73, 10) }), // recuo 10 = 1 × altura: não passa
      item('g', 85, { box: box(85, 21) }), // recuo 11: passa
      item('h', 97),
    ]);
    expect(lines.map((l) => l.para)).toEqual([true, false, false, false, true, false, true, false]);
  });
});
