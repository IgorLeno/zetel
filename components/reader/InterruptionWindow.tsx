'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon, ICONS } from './icons';

/**
 * Moldura das janelas sobre o texto. Não é modal: visual e barra seguem alcançáveis pelo teclado.
 * Esc é Pular; com `dirty`, pergunta antes de jogar fora o que foi digitado.
 */
export function InterruptionWindow({ title, icon, onSkip, dirty, skipLabel = 'Pular', children }: {
  title: string;
  icon: ReactNode;
  onSkip(): void;
  dirty: boolean;
  /** "Fechar" quando não há mais o que pular. */
  skipLabel?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const confirmId = useId();
  const windowRef = useRef<HTMLDivElement>(null);
  const backTo = useRef<HTMLElement | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const el = windowRef.current!;
    // Com teclado de toque, focar o campo cobriria a pergunta antes de ela ser lida.
    const field = matchMedia('(pointer: coarse)').matches ? null : el.querySelector('textarea');
    (field ?? el).focus({ preventScroll: true });
  }, []);

  function skip() {
    if (!dirty) return onSkip();
    backTo.current = document.activeElement as HTMLElement | null;
    setConfirming(true);
  }
  function keepAnswer() {
    setConfirming(false);
    // Depois do render: enquanto a confirmação está aberta, o conteúdo é inerte e recusa o foco.
    requestAnimationFrame(() => (backTo.current?.isConnected ? backTo.current : windowRef.current)?.focus());
  }

  function onKeyDown(e: KeyboardEvent) {
    // Enter segurado ao responder não pode acionar o botão que aparece depois.
    if (e.key === 'Enter' && e.repeat && (e.target as Element).closest('button')) e.preventDefault();
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation(); // Esc é só desta janela
    if (e.repeat) return;
    if (confirming) keepAnswer();
    else skip();
  }

  return (
    <div ref={windowRef} className="iw" role="dialog" aria-modal="false" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="iw-head" inert={confirming}>
        <span className="iw-icon" aria-hidden>{icon}</span>
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="iw-skip" title="Esc" onClick={skip}>{skipLabel}</button>
      </header>
      <div className="iw-content" inert={confirming}>{children}</div>
      {confirming && (
        <div className="iw-confirm" role="alertdialog" aria-labelledby={confirmId}>
          <p id={confirmId}>Descartar sua resposta?</p>
          <button type="button" className="btn primary" autoFocus onClick={keepAnswer}>Voltar à resposta</button>
          <button type="button" className="btn" onClick={onSkip}>Descartar</button>
        </div>
      )}
    </div>
  );
}

const SEALS = {
  fonte: ['Da fonte', ICONS.book],
  ia: ['Da IA', ICONS.spark],
  sua: ['Sua', ICONS.pencil],
} as const;

/** De quem é o texto. Uma formulação da IA nunca pode passar por trecho do material. */
export function Seal({ origin }: { origin: keyof typeof SEALS }) {
  const [label, d] = SEALS[origin];
  return <span className={`iw-seal iw-seal--${origin}`}><Icon d={d} />{label}</span>;
}
