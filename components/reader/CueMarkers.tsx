import type { ClientCue, LocatedCue } from '@/lib/reader-cues';
import type { StudyAnswer } from '@/lib/study-progress-service';
import type { Level } from '@/lib/study-script';
import type { ReaderLine } from '@/types/study-reader';
import { Icon, ICONS } from './icons';

const SIZE = 24;
const WORDS = { acertou: 'respondida, Acertou', parcial: 'respondida, Em parte', errou: 'respondida, Errou', nao_sei: 'respondida, Não sei', visto: 'vista', pulou: 'pulada' };

/** Interrupções da unidade na margem do texto: vazia para não vista ou pulada, cheia para respondida. */
export function CueMarkers({ cues, located, lines, levels, answers, disabled, onOpen }: {
  cues: ClientCue[];
  located: LocatedCue[];
  lines: ReaderLine[];
  /** Níveis em uso; item já visto aparece sempre. */
  levels: Level[];
  answers: StudyAnswer[];
  disabled: boolean;
  onOpen(cueId: string): void;
}) {
  const markers = cues.flatMap((cue) => {
    const box = lines[located.find(({ id }) => id === cue.id)?.endLine ?? -1]?.box;
    const rows = answers.filter(({ cueId }) => cueId === cue.id);
    if (cue.type === 'visual' || !box || !(rows.length || levels.includes(cue.level))) return [];
    // Pular a volta não desfaz a resposta de antes.
    const row = rows.findLast(({ result }) => result !== 'pulou') ?? rows.at(-1);
    return [{ id: cue.id, type: cue.type, result: row?.result, top: box.top + box.height / 2 - SIZE / 2 }];
  }).sort((a, b) => a.top - b.top);
  let floor = -Infinity;
  return markers.map(({ id, type, result, top }, i) => {
    // Duas na mesma linha ficam uma embaixo da outra.
    const at = Math.max(top, floor);
    floor = at + SIZE;
    const name = `${type === 'question' ? 'Pergunta' : 'Definição'} ${i + 1}: ${result ? WORDS[result] : 'não vista'}`;
    return (
      <button key={id} type="button" className={`cue-marker cue-marker--${type}`} data-done={result !== undefined && result !== 'pulou'}
        style={{ top: at }} aria-label={name} title={name} disabled={disabled}
        onClick={(e) => {
          e.stopPropagation(); // na página, o clique leva a leitura até ali
          onOpen(id);
        }}>
        <span><Icon d={type === 'question' ? ICONS.question : ICONS.book} /></span>
      </button>
    );
  });
}
