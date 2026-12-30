'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { ReaderPrefs } from '@/lib/ui-prefs';
import { Icon } from './icons';

/** Depois de escolher um valor com o mouse, devolve o teclado aos atalhos da leitura. */
function releaseMouseFocus(el: HTMLElement) {
  if (!el.matches(':focus-visible')) el.blur();
}

function IconButton({ label, keys, onClick, disabled, children }: {
  label: string;
  keys: string;
  onClick(): void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" className="reader-btn" aria-label={label} title={`${label} (${keys})`}
      onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function ReaderBar(props: {
  filename: string;
  backHref: string;
  /** Como o material se divide: página do PDF ou seção do Markdown. */
  unitName: 'Página' | 'Seção';
  unitLabel: string;
  unitIndex: number;
  unitCount: number;
  /** `false`: sem texto para guiar; ler e andar por linha ficam desligados. */
  guided: boolean;
  /** Janela de interrupção aberta: a leitura só anda por ela. */
  locked: boolean;
  /** O roteiro tem perguntas ou definições. */
  interruptions: boolean;
  playing: boolean;
  prefs: ReaderPrefs;
  onPrefs(patch: Partial<ReaderPrefs>): void;
  onTogglePlay(): void;
  onLine(dir: 1 | -1): void;
  onUnit(dir: 1 | -1): void;
  onFullscreen(): void;
  onHide(): void;
}) {
  const { prefs, onPrefs, guided, locked, playing, unitName, unitIndex, unitCount } = props;
  // Só em tela estreita: os ajustes ficam recolhidos atrás de um botão.
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="reader-bar-slot">
      <div className="reader-bar" role="toolbar" aria-label="Controles da leitura"
        // Clique de mouse (detail > 0) não prende o foco: Espaço continua sendo ler e pausar.
        onClick={(e) => { if (e.detail > 0) (e.target as Element).closest('button')?.blur(); }}>
        <Link className="reader-btn" href={props.backHref} aria-label="Voltar às fontes" title={`Voltar às fontes · ${props.filename}`}>
          <Icon d="M10 12L6 8l4-4" />
        </Link>
        <button type="button" className="reader-play" aria-keyshortcuts="Space" title="Espaço"
          onClick={props.onTogglePlay} disabled={!guided || locked}>
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d={playing ? 'M5 3.5v9M11 3.5v9' : 'M5 3.2v9.6l7.5-4.8z'} />
          </svg>
          {playing ? 'Pausar' : 'Ler'}
        </button>
        <div className="reader-group">
          <IconButton label="Linha anterior" keys="↑" onClick={() => props.onLine(-1)} disabled={!guided || locked}><Icon d="M8 13V3M4 7l4-4 4 4" /></IconButton>
          <IconButton label="Próxima linha" keys="↓" onClick={() => props.onLine(1)} disabled={!guided || locked}><Icon d="M8 3v10M4 9l4 4 4-4" /></IconButton>
        </div>
        <div className="reader-group reader-unit">
          <IconButton label={`${unitName} anterior`} keys="PgUp" onClick={() => props.onUnit(-1)} disabled={locked || unitIndex === 0}>
            <Icon d="M10 12L6 8l4-4" />
          </IconButton>
          <span className="reader-unit-label" title={props.unitLabel} aria-live="polite">
            <span>{props.unitLabel}</span> <small>{unitIndex + 1}/{unitCount}</small>
          </span>
          <IconButton label={`Próxima ${unitName.toLowerCase()}`} keys="PgDn" onClick={() => props.onUnit(1)} disabled={locked || unitIndex === unitCount - 1}>
            <Icon d="M6 4l4 4-4 4" />
          </IconButton>
        </div>
        <button type="button" className="reader-btn reader-settings-toggle" aria-label="Ajustes da leitura"
          aria-expanded={settingsOpen} aria-controls="reader-settings" onClick={() => setSettingsOpen((open) => !open)}>
          <Icon d="M2.5 5h6M12 5h1.5M2.5 11H4M7.5 11h6M10.2 3.3v3.4M5.8 9.3v3.4" />
        </button>
        <div id="reader-settings" className={`reader-settings${settingsOpen ? ' open' : ''}`}>
          <div className="reader-group" role="group" aria-label="Ritmo">
            <IconButton label="Diminuir ritmo" keys="−" onClick={() => onPrefs({ wpm: prefs.wpm - 10 })} disabled={!guided || prefs.wpm <= 100}>
              <Icon d="M3.5 8h9" />
            </IconButton>
            <input type="range" min={100} max={350} step={10} value={prefs.wpm} aria-label="Ritmo em palavras por minuto"
              disabled={!guided}
              onChange={(e) => onPrefs({ wpm: Number(e.target.value) })}
              onPointerUp={(e) => releaseMouseFocus(e.currentTarget)} />
            <IconButton label="Aumentar ritmo" keys="+" onClick={() => onPrefs({ wpm: prefs.wpm + 10 })} disabled={!guided || prefs.wpm >= 350}>
              <Icon d="M3.5 8h9M8 3.5v9" />
            </IconButton>
            <span className="reader-value" title="Palavras por minuto">{prefs.wpm} ppm</span>
          </div>
          <select aria-label="Linhas destacadas" title="Linhas destacadas" value={prefs.band} disabled={!guided}
            onChange={(e) => { onPrefs({ band: Number(e.target.value) as ReaderPrefs['band'] }); releaseMouseFocus(e.target); }}>
            {[1, 3, 5, 7, 9, 11].map((n) => <option key={n} value={n}>{n === 1 ? '1 linha' : `${n} linhas`}</option>)}
          </select>
          <select aria-label="Rolagem" title="Rolagem" disabled={!guided} value={prefs.scroll === 'every' ? `every:${prefs.every}` : prefs.scroll}
            onChange={(e) => {
              const [scroll, every] = e.target.value.split(':');
              onPrefs({
                scroll: scroll as ReaderPrefs['scroll'],
                ...(every && { every: Number(every) as ReaderPrefs['every'] }),
              });
              releaseMouseFocus(e.target);
            }}>
            <option value="zone">Rolar por zona</option>
            <option value="every:1">Rolar a cada linha</option>
            {[3, 5, 10].map((n) => <option key={n} value={`every:${n}`}>Rolar a cada {n} linhas</option>)}
            <option value="manual">Rolagem manual</option>
          </select>
          <select aria-label="Interrupções" title="Interrupções" disabled={!props.interruptions} value={prefs.density}
            onChange={(e) => { onPrefs({ density: e.target.value as ReaderPrefs['density'] }); releaseMouseFocus(e.target); }}>
            <option value="menos">Interrupções: Menos</option>
            <option value="normal">Interrupções: Normal</option>
            <option value="mais">Interrupções: Mais</option>
          </select>
          <div className="reader-group" role="group" aria-label="Tamanho do texto">
            <IconButton label="Diminuir texto" keys="[" onClick={() => onPrefs({ zoom: prefs.zoom - 0.1 })} disabled={prefs.zoom <= 0.7}>
              <span className="reader-a reader-a--sm" aria-hidden>A</span>
            </IconButton>
            <span className="reader-value">{Math.round(prefs.zoom * 100)}%</span>
            <IconButton label="Aumentar texto" keys="]" onClick={() => onPrefs({ zoom: prefs.zoom + 0.1 })} disabled={prefs.zoom >= 2}>
              <span className="reader-a" aria-hidden>A</span>
            </IconButton>
          </div>
          <div className="reader-group">
            <IconButton label="Tela cheia" keys="F" onClick={props.onFullscreen}>
              <Icon d="M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10" />
            </IconButton>
            <IconButton label="Esconder a barra" keys="H" onClick={props.onHide}><Icon d="M4 12.5l4-4 4 4M3 4h10" /></IconButton>
          </div>
        </div>
      </div>
    </div>
  );
}
