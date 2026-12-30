import type { ClientCue, LocatedCue } from './reader-cues';
import type { Level } from './study-script';
import type { StudyAnswer } from './study-progress-service';
import type { ReaderPrefs } from './ui-prefs';

/** Quando interromper e o que volta (SPEC-023, §5.4 e §5.5 do desenho). Puro: roda no navegador. */

export type Density = ReaderPrefs['density'];

/** Níveis que cada frequência mostra. */
export const LEVELS: Record<Density, Level[]> = {
  menos: ['essencial'],
  normal: ['essencial', 'normal'],
  mais: ['essencial', 'normal', 'extra'],
};

/** Interrupções cujo trecho termina na linha `k`, na ordem do arquivo. */
export function dueCues(
  cues: ClientCue[],
  located: LocatedCue[],
  k: number,
  density: Density,
  done: Set<string>,
): string[] {
  const ending = new Set(located.filter(({ endLine }) => endLine === k).map(({ id }) => id));
  return cues
    .filter((cue) => cue.type !== 'visual' && LEVELS[density].includes(cue.level) && ending.has(cue.id) && !done.has(cue.id))
    .map(({ id }) => id);
}

/** A resposta que deixou cada conceito em aberto, na ordem em que os conceitos apareceram. */
function openAnswers(answers: StudyAnswer[]): StudyAnswer[] {
  const latest = new Map<string, StudyAnswer>();
  for (const answer of answers) {
    if (answer.result !== 'visto' && answer.result !== 'pulou') latest.set(answer.conceptId, answer);
  }
  return [...latest.values()].filter(({ result }) => result !== 'acertou');
}

export function openConcepts(answers: StudyAnswer[]): { conceptId: string; cueId: string }[] {
  return openAnswers(answers).map(({ conceptId, cueId }) => ({ conceptId, cueId }));
}

/**
 * Item a perguntar de novo agora. Cada conceito volta uma vez só, ainda que a volta seja pulada.
 * `exists`: pergunta que saiu do roteiro não volta nem segura as outras, mas a resposta dela conta.
 */
export function pendingRetry(
  answers: StudyAnswer[],
  atEnd: boolean,
  exists: (cueId: string) => boolean = () => true,
): string | null {
  const returned = new Set(answers.filter(({ attempt }) => attempt === 2).map(({ conceptId }) => conceptId));
  const ready = openAnswers(answers).find((open) => {
    if (returned.has(open.conceptId) || !exists(open.cueId)) return false;
    if (atEnd) return true;
    // Item que já tinha linha antes só teve o resultado trocado: não é outra interrupção.
    const before = new Set(answers.filter(({ id }) => id <= open.id).map(({ cueId }) => cueId));
    const others = answers.filter(({ attempt, cueId }) => attempt === 1 && !before.has(cueId));
    return new Set(others.map(({ cueId }) => cueId)).size >= 2;
  });
  return ready?.cueId ?? null;
}
