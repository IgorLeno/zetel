'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ClientVisual } from '@/lib/reader-cues';

const SCENE_TIMEOUT_MS = 5000;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function onReducedMotion(notify: () => void) {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

/** O `ThemeToggle` troca `data-theme` no <html>. */
function onTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

interface SceneControls {
  playing: boolean;
  /** Mexeram na cena: a leitura precisa parar. */
  onInteract(): void;
  /** `false`: outro lugar da tela já decide quando a leitura volta. */
  canResume: boolean;
  /** Retoma a leitura e devolve o teclado ao texto. */
  onResume(): void;
}

/** Visual do trecho; sem visual, só o título da seção. */
export function VisualStage({ cue, assets, label, ...controls }: SceneControls & {
  cue: ClientVisual | null;
  /** Endereço da pasta do roteiro. */
  assets: string;
  label: string;
}) {
  if (!cue) return <p className="visual-stage visual-stage--empty" data-testid="visual-stage">{label}</p>;
  const src = `${assets}/${cue.asset}`;
  // A chave recomeça o carregamento quando o visual muda; dentro do mesmo visual, nada recarrega.
  return cue.kind === 'scene'
    ? <Scene key={cue.id} cue={cue} src={src} {...controls} />
    : <Picture key={cue.id} cue={cue} src={src} />;
}

function Fallback({ alt, problem }: { alt: string; problem: string }) {
  return (
    <div className="visual-fallback" role="status">
      <p>{alt}</p>
      <small>{problem}</small>
    </div>
  );
}

function Picture({ cue, src }: { cue: ClientVisual; src: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className="visual-stage" data-testid="visual-stage" data-visual={cue.id}>
      {failed
        ? <Fallback alt={cue.alt} problem="A imagem não carregou" />
        : <img src={src} alt={cue.alt} onError={() => setFailed(true)} />}
      {cue.credit && <figcaption>{cue.credit}</figcaption>}
    </figure>
  );
}

function Scene({ cue, src, playing, canResume, onInteract, onResume }: SceneControls & { cue: ClientVisual; src: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [late, setLate] = useState(false);
  /** Carregou de novo: saiu do arquivo do roteiro. Sair do app já é barrado pela CSP da página. */
  const [left, setLeft] = useState(false);
  const loaded = useRef(false);
  /** O teclado pode ter ficado dentro da cena, onde os atalhos da leitura não chegam. */
  const [touched, setTouched] = useState(false);
  const reduced = useSyncExternalStore(onReducedMotion, () => matchMedia(REDUCED_MOTION).matches);
  const theme = useSyncExternalStore(onTheme, () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));

  // A origem da cena é opaca: não há outro `targetOrigin` possível.
  const send = (message: { type: string; theme?: string }) => frame.current?.contentWindow?.postMessage(message, '*');

  useEffect(() => {
    const touch = () => {
      setTouched(true);
      onInteract();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'zetel:scene-ready') setReady(true);
      if (e.data?.type === 'zetel:scene-interaction') touch();
    };
    // Clique ou Tab leva o foco para a cena, mesmo que ela não avise.
    const onBlur = () => {
      if (document.activeElement === frame.current) touch();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('blur', onBlur);
    };
  }, [onInteract]);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLate(true), SCENE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (ready) send({ type: 'zetel:theme', theme });
  }, [ready, theme]);
  useEffect(() => {
    if (ready) send({ type: reduced ? 'zetel:pause' : 'zetel:play' });
  }, [ready, reduced]);
  useEffect(() => {
    if (playing) setTouched(false);
  }, [playing]);

  return (
    <div className="visual-stage" data-testid="visual-stage" data-visual={cue.id}>
      <div className="visual-box">
        {/* Invisível até avisar que está pronta: um 404 mostraria o JSON do erro. */}
        {!left && (
          <iframe ref={frame} src={src} title={cue.alt} sandbox="allow-scripts" data-ready={ready}
            onLoad={() => { if (loaded.current) setLeft(true); loaded.current = true; }} />
        )}
        {(left || !ready) && (left || late
          ? <Fallback alt={cue.alt} problem="A animação não carregou" />
          : <p className="visual-wait" role="status">Carregando a animação…</p>)}
      </div>
      <div className="visual-actions">
        {touched && !playing && canResume && <button type="button" className="btn primary" onClick={onResume}>Continuar leitura</button>}
        {ready && !left && reduced && (
          <button type="button" className="btn" onClick={(e) => {
            send({ type: 'zetel:play' });
            if (e.detail > 0) e.currentTarget.blur(); // clique de mouse: Espaço continua sendo ler e pausar
          }}>Reproduzir</button>
        )}
      </div>
    </div>
  );
}
