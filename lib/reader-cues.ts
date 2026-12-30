import type { ReaderLine } from '@/types/study-reader';
import type { DefinitionCue, QuestionCue, ScriptConcept, VisualCue } from './study-script';
import { quoteForm, quoteMatches, quoteNeedles } from './text-match';

/** Itens do roteiro na tela (SPEC-023, §7.3 e §7.4 do desenho). Puro; servidor e leitor usam os mesmos tipos. */

/** Item como chega do GET: sem gabarito e com o lugar já resolvido. */
export type ClientCue = (VisualCue | Omit<QuestionCue, 'expected' | 'reference_answer'> | DefinitionCue) & {
  unit: string;
  endUnit: string | null;
  quote: string;
  endQuote: string | null;
  occurrence?: number;
  endOccurrence?: number;
};

export type ClientVisual = Extract<ClientCue, { type: 'visual' }>;

export type ClientScript =
  | { status: 'none' }
  | { status: 'invalid'; errorCount: number }
  | {
      status: 'ok';
      revision: number;
      concepts: ScriptConcept[];
      /** Visuais primeiro, na ordem de leitura; depois as interrupções, na ordem do arquivo. */
      cues: ClientCue[];
      lostCount: number;
      sourceChanged: boolean;
    };

/** Linhas do item na unidade aberta. Interrupção termina na linha em que o trecho acaba. */
export interface LocatedCue {
  id: string;
  /** `null`: começa em outra unidade. */
  startLine: number | null;
  /** `null`: termina em outra unidade ou é um visual sem fim. */
  endLine: number | null;
}

/** Lugar, nas linhas medidas, dos itens que começam ou terminam em `unit`. */
export function locateCues(
  cues: ClientCue[],
  unit: string,
  lines: ReaderLine[],
): { located: LocatedCue[]; lost: string[] } {
  const starts: number[] = [];
  let text = '';
  for (const line of lines) {
    starts.push(text.length);
    text += `${line.text}\n`;
  }
  // Normaliza a unidade uma vez só: um roteiro pode ter 2.000 itens.
  const form = quoteForm(text);
  const find = (quote: string, occurrence = 1) => quoteMatches(form, quoteNeedles(quote), occurrence)[occurrence - 1];
  const lineAt = (offset: number) => starts.findLastIndex((start) => start <= offset);

  const located: LocatedCue[] = [];
  const lost: string[] = [];
  for (const cue of cues) {
    const starting = cue.unit === unit;
    const ending = cue.endUnit === unit;
    if (!starting && !ending) continue;
    const from = starting ? find(cue.quote, cue.occurrence) : undefined;
    const to = cue.type !== 'visual' ? from : ending ? find(cue.endQuote ?? '', cue.endOccurrence) : undefined;
    if ((starting && !from) || (ending && !to)) lost.push(cue.id);
    else located.push({ id: cue.id, startLine: from ? lineAt(from.start) : null, endLine: to ? lineAt(to.end - 1) : null });
  }
  return { located, lost };
}

/** Visual que vale na linha `k`: o último que começou, se ainda não terminou. */
export function activeVisual(
  cues: ClientCue[],
  unitOrder: string[],
  unit: string,
  located: LocatedCue[],
  k: number,
): string | null {
  const here = unitOrder.indexOf(unit);
  let active: string | null = null;
  for (const cue of cues) {
    if (cue.type !== 'visual') continue;
    const start = unitOrder.indexOf(cue.unit);
    const end = cue.endUnit === null ? Infinity : unitOrder.indexOf(cue.endUnit);
    const place = located.find(({ id }) => id === cue.id);
    if ((start === here || end === here) && !place) continue; // perdeu o lugar nesta unidade
    if (start > here || (place?.startLine ?? 0) > k) continue;
    active = end < here || (place?.endLine ?? Infinity) < k ? null : cue.id;
  }
  return active;
}
