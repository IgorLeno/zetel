'use client';

import { useId, useState, type ReactNode } from 'react';
import type { Anchor, Definition, ScriptConcept } from '@/lib/study-script';
import { MathText } from '@/components/MathText';
import { Icon, ICONS } from './icons';
import { InterruptionWindow, Seal } from './InterruptionWindow';

/** Página ou seção de um trecho, como aparece para o leitor. */
export type PlaceOf = (at: Anchor) => string | null;

/** Formulações do conceito, uma por vez; a da fonte vem primeiro. */
export function Definitions({ definitions, placeOf }: { definitions: Definition[]; placeOf: PlaceOf }) {
  const ordered = [...definitions].sort((a, b) => Number(b.origin === 'fonte') - Number(a.origin === 'fonte'));
  const [index, setIndex] = useState(0);
  const [long, setLong] = useState(false);
  const longId = useId();
  const { origin, short, long: longText, at } = ordered[index];
  const place = at ? placeOf(at) : null;
  return (
    <div className="iw-definitions">
      <div className="iw-origin">
        {ordered.length > 1 ? (
          <div className="iw-switch" role="group" aria-label="Origem da definição">
            {ordered.map((definition, i) => (
              <button key={i} type="button" aria-pressed={i === index} onClick={() => { setIndex(i); setLong(false); }}>
                <Seal origin={definition.origin} />
              </button>
            ))}
          </div>
        ) : <Seal origin={origin} />}
        {place && <span className="iw-place">{place}</span>}
      </div>
      <p className={`iw-short iw-short--${origin}`}><MathText text={short} /></p>
      {longText && (
        <>
          <button type="button" className="iw-more" aria-expanded={long} aria-controls={longId} onClick={() => setLong(!long)}>
            <Icon d={long ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4'} />
            {long ? 'Esconder definição longa' : 'Ver definição longa'}
          </button>
          <div id={longId} className="iw-long" hidden={!long}>{long && <MathText text={longText} />}</div>
        </>
      )}
    </div>
  );
}

export function DefinitionCard({ concept, placeOf, seen, onSkip, onContinue, actions }: {
  concept: ScriptConcept;
  placeOf: PlaceOf;
  /** Reaberta depois de vista: não há o que pular. */
  seen: boolean;
  onSkip(): void;
  onContinue(): void;
  actions: ReactNode;
}) {
  return (
    <InterruptionWindow title="Definição" icon={<Icon d={ICONS.book} />} dirty={false} onSkip={onSkip} skipLabel={seen ? 'Fechar' : undefined}>
      <div className="iw-body">
        <h3 className="iw-concept">{concept.name}</h3>
        <Definitions definitions={concept.definitions} placeOf={placeOf} />
      </div>
      <footer className="iw-foot">
        <button type="button" className="btn primary" onClick={onContinue}>Continuar</button>
        {actions}
      </footer>
    </InterruptionWindow>
  );
}
