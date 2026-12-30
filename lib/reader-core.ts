/** Regras puras da leitura ativa (ritmo, faixa, rolagem), portadas do BookTrack. */
import type { ReaderLine } from '@/types/study-reader';

const MIN_LINE_S = 0.6;
const PARA_PAUSE_S = 0.45;
const MIN_ATOMIC_S = 4;

/** Segundos que o destaque fica numa linha no ritmo `wpm`, com respiro antes de parágrafo. */
export function lineSeconds(line: ReaderLine, next: ReaderLine | null, wpm: number): number {
  const base = (Math.max(1, line.words) * 60) / wpm;
  const pause = next?.para ? PARA_PAUSE_S : 0;
  return Math.max(line.atomic ? MIN_ATOMIC_S : MIN_LINE_S, base) + pause;
}

/** Índices das `size` linhas em torno de `k`; em faixa par, a linha a mais fica à frente. */
export function bandLines(count: number, k: number, size: number): number[] {
  const first = k - Math.floor((size - 1) / 2);
  const out: number[] = [];
  for (let j = Math.max(0, first); j < Math.min(count, first + size); j++) out.push(j);
  return out;
}

export type ScrollMode = 'zone' | 'every' | 'manual';

/**
 * Fração da altura visível em que a linha marcada deve ficar, ou `null` para não rolar.
 * Salto, unidade nova ou linha fora da vista reposicionam em qualquer modo.
 */
export function scrollPlacement(o: {
  mode: ScrollMode;
  every: number;
  linesSinceScroll: number;
  kind: 'step' | 'jump';
  pageChanged: boolean;
  markTop: number;
  markBottom: number;
  viewH: number;
}): number | null {
  const outOfView = o.markBottom > o.viewH || o.markTop < 0;
  if (o.pageChanged || o.kind === 'jump') return 0.2;
  if (o.mode === 'manual') return outOfView ? 0.2 : null;
  if (o.mode === 'every') return o.linesSinceScroll >= o.every || outOfView ? 0.3 : null;
  return o.markBottom > 0.8 * o.viewH || o.markTop < 0.06 * o.viewH ? 0.2 : null;
}

/** Índice da linha que contém a palavra `word` da unidade (0 se não houver linhas). */
export function lineAtWord(lines: ReaderLine[], word: number): number {
  let k = 0;
  while (k + 1 < lines.length && lines[k + 1].wordStart <= word) k++;
  return k;
}

/** Texto do parágrafo que contém a linha `k`, cortado em `maxChars`. */
export function paragraphAt(lines: ReaderLine[], k: number, maxChars: number): string {
  if (!lines[k]) return '';
  let start = k;
  while (start > 0 && !lines[start].para) start--;
  let end = k + 1;
  while (end < lines.length && !lines[end].para) end++;
  return lines.slice(start, end).map((l) => l.text).join(' ').slice(0, maxChars);
}

/** Trechos lidos: frações 0..1 de cada unidade, porque servidor e tela contam palavras de modo diferente. */
export type ReadRanges = Record<string, [number, number][]>;

/** Folga de arredondamento entre o fim de uma linha e o começo da seguinte. */
const RANGE_GAP = 1e-6;

export function mergeReadRanges(a: ReadRanges, b: ReadRanges): ReadRanges {
  const out: ReadRanges = {};
  for (const unit of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const merged: [number, number][] = [];
    for (const [start, end] of [...(a[unit] ?? []), ...(b[unit] ?? [])].sort((x, y) => x[0] - y[0])) {
      const last = merged.at(-1);
      if (last && start <= last[1] + RANGE_GAP) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    }
    out[unit] = merged;
  }
  return out;
}

/** Fração lida de `unit`; `ranges` precisa vir de `mergeReadRanges`. */
export function coverage(ranges: ReadRanges, unit: string): number {
  return (ranges[unit] ?? []).reduce((sum, [start, end]) => sum + end - start, 0);
}
