'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { bandLines, lineAtWord, scrollPlacement } from '@/lib/reader-core';
import type { ReaderSourceFailure, ReaderUnit } from '@/lib/reader-source';
import { READER_PREFS, readUiPref, writeUiPref, type ReaderPrefs } from '@/lib/ui-prefs';
import type { ReaderLine } from '@/types/study-reader';
import { useReadingClock } from './hooks/useReadingClock';
import { MarkdownText } from './MarkdownText';
import { ReaderBar } from './ReaderBar';
import './reader.css';

interface Source {
  file: { filename: string; kind: 'pdf' | 'markdown' };
  units: Omit<ReaderUnit, 'contentText'>[];
}

type Load =
  | { status: 'loading' }
  | { status: 'ready'; source: Source }
  | { status: 'unavailable'; failure: ReaderSourceFailure }
  | { status: 'error'; message: string };

const FAILURES: Record<Exclude<ReaderSourceFailure, 'needs_processing'>, string> = {
  no_text: 'Este material não tem texto para ler.',
  missing_file: 'O arquivo deste material não foi encontrado na pasta do estudo.',
};

/** Onde a leitura está. Objeto novo a cada movimento, mesmo para a mesma palavra. */
interface Position {
  unit: number;
  /** Índice da palavra na unidade; `Infinity` = última linha. */
  word: number;
  kind: 'step' | 'jump';
}

async function fetchSource(url: string): Promise<Load> {
  try {
    const res = await fetch(url);
    // Um 500 do servidor pode vir sem corpo JSON.
    const data = await res.json().catch(() => null);
    if (res.ok && data?.units?.length) return { status: 'ready', source: data as Source };
    if (res.status === 409 && data?.failure) return { status: 'unavailable', failure: data.failure };
    return { status: 'error', message: data?.error ?? 'Não foi possível abrir este material.' };
  } catch {
    return { status: 'error', message: 'Erro de rede ao abrir este material.' };
  }
}

/** Leitura no ritmo do leitor: uma unidade por vez, com a faixa sobre a linha atual (SPEC-023). */
export function StudyReader({ zetelId, fileId }: { zetelId: string; fileId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [processing, setProcessing] = useState(false);
  const [processed, setProcessed] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<ReaderPrefs>(() => READER_PREFS.parse(null));
  const [barHidden, setBarHidden] = useState(false);
  const [lines, setLines] = useState<ReaderLine[]>([]);
  const [pos, setPos] = useState<Position>({ unit: 0, word: 0, kind: 'jump' });
  const [playing, setPlaying] = useState(false);

  const rootRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const placed = useRef<{ pos: Position | null; top: number; linesSinceScroll: number }>({ pos: null, top: 0, linesSinceScroll: 0 });

  const reload = useCallback(async () => {
    setLoad({ status: 'loading' });
    setLoad(await fetchSource(`/api/zetels/${zetelId}/reader/${fileId}`));
  }, [zetelId, fileId]);

  useEffect(() => {
    setPrefs(readUiPref(READER_PREFS));
    void reload();
  }, [reload]);

  async function processNow() {
    setProcessing(true);
    setProcessError(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/process`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setProcessError(data?.error ?? 'Falha ao processar.');
        return;
      }
      setProcessed(true);
      await reload();
      router.refresh(); // atualiza o aviso de leitura desatualizada
    } catch {
      setProcessError('Erro de rede ao processar.');
    } finally {
      setProcessing(false);
    }
  }

  /** Único ponto que para a leitura; voltar é sempre ação do leitor. */
  const pause = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause]);

  const source = load.status === 'ready' ? load.source : null;
  const units = source?.units ?? [];
  const k = lineAtWord(lines, pos.word);
  const line = lines[k] as ReaderLine | undefined;
  const word = line ? Math.min(pos.word, line.wordStart + line.words - 1) : 0;
  const band = bandLines(lines.length, k, prefs.band).map((j) => lines[j].box);
  const bandTop = Math.min(...band.map((b) => b.top));
  const bandBottom = Math.max(...band.map((b) => b.top + b.height));

  function openUnit(unit: number, at: number) {
    if (!units[unit]) return;
    setLines([]);
    setPos({ unit, word: at, kind: 'jump' });
  }

  function moveLine(dir: 1 | -1) {
    const next = lines[k + dir];
    if (next) setPos({ unit: pos.unit, word: next.wordStart, kind: 'step' });
    else openUnit(pos.unit + dir, dir > 0 ? 0 : Infinity);
  }

  function goToHeight(y: number) {
    const distance = ({ box }: ReaderLine) => Math.max(box.top - y, y - box.top - box.height, 0);
    const target = lines.reduce((best, l, i) => (distance(l) < distance(lines[best]) ? i : best), 0);
    if (!lines[target]) return;
    setPos({ unit: pos.unit, word: lines[target].wordStart, kind: Math.abs(target - k) <= 1 ? 'step' : 'jump' });
  }

  function updatePrefs(patch: Partial<ReaderPrefs>) {
    const next = READER_PREFS.parse(JSON.stringify({ ...prefs, ...patch }));
    setPrefs(next);
    writeUiPref(READER_PREFS, next);
  }

  function toggleFullscreen() {
    const change = document.fullscreenElement ? document.exitFullscreen() : rootRef.current?.requestFullscreen();
    change?.catch(() => { /* o navegador recusou: a leitura segue na janela */ });
  }

  useReadingClock({
    lines, k, playing: playing && source !== null, wpm: prefs.wpm,
    onLineRead: () => {
      if (k + 1 >= lines.length && !units[pos.unit + 1]) pause();
      else moveLine(1);
    },
  });

  // O texto acompanha a faixa. Zoom, janela ou imagem nova: a linha fica na mesma altura da tela.
  useLayoutEffect(() => {
    const view = scrollRef.current;
    const page = pageRef.current;
    if (!view || !page || !line) return;
    const last = placed.current;
    const moved = last.pos !== pos;
    const delta = line.box.top - last.top;
    const unitChanged = last.pos?.unit !== pos.unit;
    last.pos = pos;
    last.top = line.box.top;
    if (!moved) {
      view.scrollTop += delta;
      return;
    }
    if (pos.kind === 'step') last.linesSinceScroll++;
    const offset = page.getBoundingClientRect().top - view.getBoundingClientRect().top;
    // Faixa mais alta que a zona de leitura (tabela, código): quem precisa caber é a linha atual.
    const tall = bandBottom - bandTop > 0.6 * view.clientHeight;
    const top = tall ? line.box.top : bandTop;
    const bottom = tall ? line.box.top + line.box.height : bandBottom;
    const place = scrollPlacement({
      mode: prefs.scroll, every: prefs.every, linesSinceScroll: last.linesSinceScroll,
      kind: pos.kind, pageChanged: unitChanged,
      markTop: offset + top, markBottom: offset + bottom, viewH: view.clientHeight,
    });
    if (place === null) return;
    last.linesSinceScroll = 0;
    const smooth = pos.kind === 'step' && !unitChanged && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    view.scrollTo({ top: view.scrollTop + offset + top - place * view.clientHeight, behavior: smooth ? 'smooth' : 'auto' });
    // Só um movimento ou uma medição nova rola o texto; mudar preferência não.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, pos]);

  function onTextClick(e: MouseEvent<HTMLDivElement>) {
    const page = e.currentTarget;
    const link = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null;
    const href = link?.getAttribute('href') ?? '';
    if (link && /^(https?|mailto):/i.test(href)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return;
    }
    let y = e.clientY;
    if (link) {
      e.preventDefault(); // nunca navega o app: caminho relativo não é página do Zetel
      const id = href.startsWith('#') && href.slice(1);
      if (!id) return;
      // Os ids vêm da fonte, sem prefixo: procurar só dentro do texto.
      const target = page.querySelector(`#${CSS.escape(safeDecode(id))}`);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      y = rect.top + rect.height / 2;
    } else if (!getSelection()?.isCollapsed) return; // fim de uma seleção de texto
    goToHeight(y - page.getBoundingClientRect().top);
  }

  const togglePlay = () => (playing ? pause() : setPlaying(true));

  // Sem lista de dependências: o atalho sempre enxerga a posição e as preferências do último render.
  useEffect(() => {
    if (!source || source.file.kind !== 'markdown') return;
    const shortcuts: Record<string, () => void> = {
      ' ': togglePlay,
      ArrowDown: () => moveLine(1),
      ArrowUp: () => moveLine(-1),
      PageDown: () => openUnit(pos.unit + 1, 0),
      PageUp: () => openUnit(pos.unit - 1, 0),
      '+': () => updatePrefs({ wpm: prefs.wpm + 10 }),
      '=': () => updatePrefs({ wpm: prefs.wpm + 10 }),
      '-': () => updatePrefs({ wpm: prefs.wpm - 10 }),
      ']': () => updatePrefs({ zoom: prefs.zoom + 0.1 }),
      '[': () => updatePrefs({ zoom: prefs.zoom - 0.1 }),
      h: () => setBarHidden((now) => !now),
      f: toggleFullscreen,
    };
    const onKey = (e: KeyboardEvent) => {
      const run = shortcuts[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      const target = e.target instanceof Element ? e.target : null;
      if (!run || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      // Botão com foco (só por teclado): Espaço aciona o botão, não a leitura.
      if (e.key === ' ' && target?.closest('button')) return;
      e.preventDefault();
      if (e.repeat && ' hf'.includes(e.key.toLowerCase())) return; // tecla segurada não liga e desliga
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const backHref = `${pathname}?painel=arquivos`;

  if (!source) {
    return (
      <div className="reader-notice">
        {load.status === 'loading' && <p role="status">{processing ? 'Processando…' : 'Abrindo o material…'}</p>}
        {load.status === 'error' && (
          <>
            <p role="alert">{load.message}</p>
            <button type="button" className="btn primary" onClick={() => void reload()}>Tentar de novo</button>
          </>
        )}
        {load.status === 'unavailable' && load.failure !== 'needs_processing' && <p role="alert">{FAILURES[load.failure]}</p>}
        {load.status === 'unavailable' && load.failure === 'needs_processing' && (processed ? (
          <p role="alert">
            Este material foi processado, mas continua indisponível para leitura. Confira em Fontes se todos os
            arquivos do estudo ainda existem e abrem.
          </p>
        ) : (
          <>
            <p>Este material precisa ser processado.</p>
            {processError && <p className="feedback err" role="alert">{processError}</p>}
            <button type="button" className="btn primary" disabled={processing} onClick={() => void processNow()}>
              {processing ? 'Processando…' : 'Processar agora'}
            </button>
          </>
        ))}
        {load.status !== 'loading' && <Link className="btn" href={backHref}>Voltar às fontes</Link>}
      </div>
    );
  }

  if (source.file.kind === 'pdf') {
    return (
      <div className="reader-notice">
        <p>A leitura com faixa ainda não abre PDF.</p>
        <Link className="btn primary" href={`${pathname}?view=pdf&file=${encodeURIComponent(fileId)}`}>Abrir no leitor de PDF</Link>
        <Link className="btn" href={backHref}>Voltar às fontes</Link>
      </div>
    );
  }

  const unit = units[pos.unit];
  return (
    <section
      ref={rootRef}
      className={`study-reader${barHidden ? ' study-reader--bar-hidden' : ''}`}
      aria-label={`Leitura: ${source.file.filename}`}
      data-testid="study-reader"
      data-playing={playing}
      data-unit={pos.unit}
      data-word={word}
      data-line={k}
      data-lines={lines.length}
    >
      <ReaderBar
        filename={source.file.filename}
        backHref={backHref}
        unitLabel={unit.label}
        unitIndex={pos.unit}
        unitCount={units.length}
        playing={playing}
        prefs={prefs}
        onPrefs={updatePrefs}
        onTogglePlay={togglePlay}
        onLine={moveLine}
        onUnit={(dir) => openUnit(pos.unit + dir, 0)}
        onFullscreen={toggleFullscreen}
        onHide={() => {
          (document.activeElement as HTMLElement | null)?.blur();
          setBarHidden(true);
        }}
      />
      <div ref={scrollRef} className="reader-scroll" role="region" aria-label="Texto" tabIndex={0}>
        <div ref={pageRef} className="reader-page" onClick={onTextClick}>
          {line && (
            <>
              <div className="reader-band" data-testid="reader-band" style={{ top: bandTop, height: bandBottom - bandTop }} />
              <div className="reader-line" data-testid="reader-line" data-text={line.text} data-atomic={line.atomic}
                style={{ top: line.box.top, height: line.box.height }} />
            </>
          )}
          <MarkdownText key={unit.unit} html={unit.html ?? ''} zoom={prefs.zoom} onLines={setLines} />
        </div>
      </div>
    </section>
  );
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
