/** Agrupa em linhas as palavras medidas no DOM e os itens de texto do pdf.js. */
import type { Box, ReaderLine } from '@/types/study-reader';

export interface MeasuredWord {
  text: string;
  box: Box;
  block: number;
  atomic?: boolean;
}

export interface PdfItem {
  str: string;
  box: Box;
  hasEOL: boolean;
}

function union(a: Box, b: Box): Box {
  const top = Math.min(a.top, b.top);
  const left = Math.min(a.left, b.left);
  return {
    top,
    left,
    width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top,
  };
}

/** Sobreposição vertical de ao menos metade da menor altura. */
function sameRow(a: Box, b: Box): boolean {
  const overlap = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return overlap >= Math.min(a.height, b.height) / 2;
}

export function groupWords(words: MeasuredWord[]): ReaderLine[] {
  const lines: ReaderLine[] = [];
  let block: number | undefined;
  words.forEach((w, i) => {
    const line = lines.at(-1);
    if (line && w.block === block && !w.atomic && !line.atomic && sameRow(line.box, w.box)) {
      line.box = union(line.box, w.box);
      line.text += ` ${w.text}`;
      line.words++;
    } else {
      lines.push({
        box: w.box,
        text: w.text,
        words: 1,
        wordStart: i,
        para: w.block !== block,
        ...(w.atomic && { atomic: true }),
      });
    }
    block = w.block;
  });
  return lines;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function groupPdfItems(items: PdfItem[]): ReaderLine[] {
  const lines: ReaderLine[] = [];
  let text = '';
  let box: Box | null = null;
  let wordStart = 0;
  items.forEach((item, i) => {
    // O pdf.js pode partir uma palavra em vários itens: concatenar antes de contar.
    text += item.str;
    if (item.str.trim()) box = box ? union(box, item.box) : item.box;
    if (!item.hasEOL && i < items.length - 1) return;
    if (box) {
      const clean = text.trim().replace(/\s+/g, ' ');
      const words = clean.split(' ').length;
      lines.push({ box, text: clean, words, wordStart, para: false });
      wordStart += words;
    }
    text = '';
    box = null;
  });

  // Só avanços para baixo entram na mediana: troca de coluna volta ao topo.
  const advances = lines.slice(1).map((l, i) => l.box.top - lines[i].box.top);
  const usual = median(advances.filter((a) => a > 0));
  lines.forEach((l, i) => {
    l.para = i === 0 || advances[i - 1] > 1.5 * usual || l.box.left - lines[i - 1].box.left > l.box.height;
  });
  return lines;
}
