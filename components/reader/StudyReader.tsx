'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { bandLines, lineAtWord, scrollPlacement } from '@/lib/reader-core';
import { activeVisual, locateCues, type ClientCue, type ClientScript, type ClientVisual } from '@/lib/reader-cues';
import type { ReaderSourceFailure, ReaderUnit } from '@/lib/reader-source';
import type { ReadingProgress } from '@/lib/study-progress-service';
import { READER_PREFS, readUiPref, writeUiPref, type ReaderPrefs } from '@/lib/ui-prefs';
import type { ReaderLine } from '@/types/study-reader';
import { useReadingClock } from './hooks/useReadingClock';
import { useReadingProgress } from './hooks/useReadingProgress';
import { MarkdownText } from './MarkdownText';
import { ReaderBar } from './ReaderBar';
import { VisualStage } from './VisualStage';
import './reader.css';

// Só no cliente: no servidor, `pdfjs-dist` é o build do Node (como em `PdfStudyView`).
const PdfText = dynamic(() => import('./PdfText').then((m) => m.PdfText), { ssr: false });

interface Source {
  file: { filename: string; kind: 'pdf' | 'markdown' };
  units: Omit<ReaderUnit, 'contentText'>[];
  /** PDF só de imagens: abre para ver as páginas, sem faixa nem ritmo. */
  noText?: boolean;
  /** Ausente no PDF só de imagens. */
  script?: ClientScript;
  progress: ReadingProgress | null;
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

/** Linhas da unidade `unit`, medidas na tela. */
interface Measured {
  unit: number;
  lines: ReaderLine[];
  failed?: boolean;
}
const NO_LINES: ReaderLine[] = [];
const NO_CUES: ClientCue[] = [];

/** Onde a leitura está. Objeto novo a cada movimento, mesmo para a mesma palavra. */
interface Position {
  unit: number;
  /** Índice da palavra na unidade; `Infinity` = última linha. */
  word: number;
  kind: 'step' | 'jump';
  /** Abertura em que a unidade guardada não existe mais. */
  restarted?: boolean;
}

/** Posição guardada; sem ela, ou se a unidade sumiu, o começo. */
function openingPosition({ units, progress }: Source): Position {
  const unit = units.findIndex((u) => u.unit === progress?.unit);
  if (progress && unit >= 0) return { unit, word: progress.word, kind: 'jump' };
  return { unit: 0, word: 0, kind: 'jump', restarted: progress !== null };
}

async function fetchSource(url: string): Promise<Load> {
  try {
    const res = await fetch(url);
    // Um 500 do servidor pode vir sem corpo JSON.
    const data = await res.json().catch(() => null);
    if (res.ok && data?.units?.length) return { status: 'ready', source: data as Source };
    if (res.status === 409 && data?.failure === 'no_text' && data.file?.kind === 'pdf' && data.file.pageCount) {
      const units = Array.from({ length: data.file.pageCount as number }, (_, i) => ({
        unit: `p${i + 1}`, label: `Página ${i + 1}`, pageIndex: null, pageNumber: i + 1,
      }));
      return { status: 'ready', source: { file: data.file, units, noText: true, progress: data.progress } };
    }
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
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [pdfTry, setPdfTry] = useState(0);
  const [pos, setPos] = useState<Position>({ unit: 0, word: 0, kind: 'jump' });
  const [playing, setPlaying] = useState(false);

  const rootRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const placed = useRef<{ pos: Position | null; top: number; viewTop: number; linesSinceScroll: number; blankUnit: number | null }>(
    { pos: null, top: 0, viewTop: 0, linesSinceScroll: 0, blankUnit: null });

  const url = `/api/zetels/${zetelId}/reader/${fileId}`;
  const show = useCallback((next: Load) => {
    if (next.status === 'ready') setPos(openingPosition(next.source));
    setLoad(next);
  }, []);
  async function reload() {
    setLoad({ status: 'loading' });
    show(await fetchSource(url));
  }

  useEffect(() => {
    let live = true;
    setPrefs(readUiPref(READER_PREFS));
    // Uma resposta atrasada devolveria a leitura à posição de abertura.
    void fetchSource(url).then((next) => { if (live) show(next); });
    return () => { live = false; };
  }, [url, show]);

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
  const isPdf = source?.file.kind === 'pdf';
  // Medida de outra unidade (página que terminou de carregar tarde) não vale para esta.
  const current = measured?.unit === pos.unit ? measured : null;
  const lines = current?.lines ?? NO_LINES;
  const guided = !source?.noText && !current?.failed;
  const k = lineAtWord(lines, pos.word);
  const line = lines[k] as ReaderLine | undefined;
  const word = line ? Math.min(pos.word, line.wordStart + line.words - 1) : 0;
  const lastLine = lines.at(-1);
  const wordCount = lastLine ? lastLine.wordStart + lastLine.words : 0;
  // Só a posição guardada pode apontar para uma palavra que não existe: a fonte encolheu.
  const shrunk = line !== undefined && Number.isFinite(pos.word) && pos.word >= wordCount;
  const band = bandLines(lines.length, k, prefs.band)
    // No PDF, a linha vizinha pode estar em outra coluna ou no rodapé: a faixa cobriria a página inteira.
    .filter((j) => !isPdf || Math.abs(lines[j].box.top - lines[k].box.top) <= 4 * Math.abs(j - k) * lines[k].box.height)
    .map((j) => lines[j].box);
  const bandTop = Math.min(...band.map((b) => b.top));
  const bandBottom = Math.max(...band.map((b) => b.top + b.height));

  const script = source?.script;
  const cues = script?.status === 'ok' ? script.cues : NO_CUES;
  const unitId = units[pos.unit]?.unit ?? '';
  // Página do PDF que não abriu não prova que o trecho sumiu.
  const { located, lost } = useMemo(
    () => locateCues(current && !current.failed ? cues : NO_CUES, unitId, current?.lines ?? NO_LINES),
    [cues, unitId, current],
  );
  // Perdidos de todas as unidades já abertas: a contagem não diminui ao virar a página.
  const [lostIds, setLostIds] = useState<string[]>([]);
  const newlyLost = lost.filter((id) => !lostIds.includes(id));
  if (newlyLost.length) setLostIds([...lostIds, ...newlyLost]);
  // Item perdido some do roteiro inteiro, como no servidor: não reaparece na unidade seguinte.
  const placedCues = useMemo(() => cues.filter(({ id }) => !lostIds.includes(id)), [cues, lostIds]);
  const [visualId, setVisualId] = useState<string | null>(null);
  // Unidade ainda sem medida: o visual anterior fica, senão a cena recarregaria a cada página.
  const active = current ? activeVisual(placedCues, units.map((u) => u.unit), unitId, located, k) : visualId;
  if (active !== visualId) setVisualId(active);
  const visual = cues.find((cue): cue is ClientVisual => cue.type === 'visual' && cue.id === active) ?? null;

  const { failed: saveFailed, markRead } = useReadingProgress({
    url: `${url}/progress`,
    // Voltando à unidade anterior, a última palavra só é conhecida depois de medir.
    unit: current || Number.isFinite(pos.word) ? units[pos.unit]?.unit ?? null : null,
    // A palavra guardada, e não a da linha: abrir e fechar não muda a posição salva.
    word: Number.isFinite(pos.word) ? pos.word : word,
    playing,
  });

  function openUnit(unit: number, at: number) {
    if (!units[unit]) return;
    setPos({ unit, word: at, kind: 'jump' });
  }

  function moveLine(dir: 1 | -1) {
    if (!current) return; // página carregando: sem linhas ainda, a seta pularia a página inteira
    if (line && dir > 0) markRead(line.wordStart / wordCount, (line.wordStart + line.words) / wordCount);
    const next = lines[k + dir];
    if (next) setPos({ unit: pos.unit, word: next.wordStart, kind: 'step' });
    else openUnit(pos.unit + dir, dir > 0 ? 0 : Infinity);
  }

  /**
   * Linha mais próxima na altura; no empate (colunas do PDF), a mais próxima na largura.
   * No PDF, o vão entre linhas também empata: a outra coluna pode ter uma linha bem nessa altura.
   */
  function goToPoint(x: number, y: number) {
    const dy = ({ box }: ReaderLine) => Math.max(box.top - y, y - box.top - box.height, 0);
    const dx = ({ box }: ReaderLine) => Math.max(box.left - x, x - box.left - box.width, 0);
    const row = (l: ReaderLine) => (isPdf && dy(l) < 0.35 * l.box.height ? 0 : dy(l));
    const target = lines.reduce((best, l, i) => {
      const b = lines[best];
      return (row(l) - row(b) || dx(l) - dx(b) || dy(l) - dy(b)) < 0 ? i : best;
    }, 0);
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

  const onLines = useCallback((next: ReaderLine[]) => setMeasured({ unit: pos.unit, lines: next }), [pos.unit]);
  const onFail = useCallback(() => {
    setMeasured({ unit: pos.unit, lines: [], failed: true });
    pause();
  }, [pos.unit, pause]);

  useReadingClock({
    // Unidade ainda sem medida está carregando: a espera da página vazia não começa.
    lines, k, playing: playing && current !== null, wpm: prefs.wpm,
    onLineRead: () => {
      if (!line) markRead(0, 1);
      moveLine(1);
      if (k + 1 >= lines.length && !units[pos.unit + 1]) pause();
    },
  });

  // O texto acompanha a faixa. Zoom, janela ou imagem nova: a linha fica na mesma altura da tela.
  useLayoutEffect(() => {
    const view = scrollRef.current;
    const page = pageRef.current;
    if (!view || !page || !current) return;
    const last = placed.current;
    // Em tela estreita o visual entra e sai acima do texto: a linha não muda de lugar por causa dele.
    const viewTop = view.parentElement!.offsetTop;
    if (viewTop !== last.viewTop) view.scrollTop += viewTop - last.viewTop; // atribuir sem mudança cortaria a rolagem suave
    last.viewTop = viewTop;
    if (!line) {
      // Página só de imagem: começa do alto, uma vez; depois a rolagem é do leitor.
      if (last.blankUnit !== pos.unit) view.scrollTop = 0;
      last.blankUnit = pos.unit;
      return;
    }
    last.blankUnit = null;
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
    // Página de PDF mais larga que a tela: o começo das linhas da faixa precisa estar à vista.
    const left = page.getBoundingClientRect().left - view.getBoundingClientRect().left + Math.min(...band.map((b) => b.left));
    if (left < 0 || left > 64) view.scrollLeft += left - 16;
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
  }, [current, pos]);

  function onTextClick(e: MouseEvent<HTMLDivElement>) {
    const page = e.currentTarget;
    const link = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null;
    const href = link?.getAttribute('href') ?? '';
    if (link && /^(https?|mailto):/i.test(href)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return;
    }
    let x = e.clientX;
    let y = e.clientY;
    if (link) {
      e.preventDefault(); // nunca navega o app: caminho relativo não é página do Zetel
      const id = href.startsWith('#') && href.slice(1);
      if (!id) return;
      // Os ids vêm da fonte, sem prefixo: procurar só dentro do texto.
      const target = page.querySelector(`#${CSS.escape(safeDecode(id))}`);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      x = rect.left;
      y = rect.top + rect.height / 2;
    } else if (!getSelection()?.isCollapsed) return; // fim de uma seleção de texto
    const origin = page.getBoundingClientRect();
    goToPoint(x - origin.left, y - origin.top);
  }

  function resumeFromScene() {
    if (guided) setPlaying(true);
    scrollRef.current?.focus({ preventScroll: true });
  }

  const togglePlay = () => (playing ? pause() : setPlaying(true));

  // Sem lista de dependências: o atalho sempre enxerga a posição e as preferências do último render.
  useEffect(() => {
    if (!source) return;
    const shortcuts: Record<string, () => void> = {
      // Sem leitura guiada, estas teclas voltam a rolar a página.
      ...(guided && {
        ' ': togglePlay,
        ArrowDown: () => moveLine(1),
        ArrowUp: () => moveLine(-1),
        '+': () => updatePrefs({ wpm: prefs.wpm + 10 }),
        '=': () => updatePrefs({ wpm: prefs.wpm + 10 }),
        '-': () => updatePrefs({ wpm: prefs.wpm - 10 }),
      }),
      PageDown: () => openUnit(pos.unit + 1, 0),
      PageUp: () => openUnit(pos.unit - 1, 0),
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

  const unit = units[pos.unit];
  const notice = saveFailed ? 'Não consegui guardar sua posição'
    : pos.restarted ? 'O material mudou; recomecei do início'
    : shrunk ? 'O material mudou; continuei do fim deste trecho'
    : null;
  const lostTotal = script?.status === 'ok' ? script.lostCount + lostIds.length : 0;
  const scriptNotice = script?.status === 'invalid' ? 'O roteiro deste material tem erros; a leitura segue sem ele'
    : [
      script?.status === 'ok' && script.sourceChanged && 'O material mudou depois do roteiro',
      lostTotal === 1 && '1 item do roteiro perdeu o lugar',
      lostTotal > 1 && `${lostTotal} itens do roteiro perderam o lugar`,
    ].filter(Boolean).join('. ');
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
        unitName={isPdf ? 'Página' : 'Seção'}
        unitLabel={unit.label}
        unitIndex={pos.unit}
        unitCount={units.length}
        guided={guided}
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
      {source.noText && (
        <p className="reader-warning" role="status">Este PDF não tem texto; a leitura guiada não funciona nele</p>
      )}
      {current?.failed && (
        <p className="reader-warning" role="alert">
          Não foi possível abrir esta página do PDF.{' '}
          <button type="button" className="btn" onClick={() => { setMeasured(null); setPdfTry((n) => n + 1); }}>Tentar de novo</button>
        </p>
      )}
      <div className="reader-body">
        <div className="reader-main">
          {isPdf && !current && <p className="reader-wait" role="status">Abrindo a página…</p>}
          <div ref={scrollRef} className={`reader-scroll${isPdf ? ' reader-scroll--pdf' : ''}`} role="region" aria-label="Texto" tabIndex={0}>
            <div ref={pageRef} className="reader-page" onClick={onTextClick}>
              {line && (
                <>
                  <div className="reader-band" data-testid="reader-band" style={{ top: bandTop, height: bandBottom - bandTop }} />
                  <div className="reader-line" data-testid="reader-line" data-text={line.text} data-atomic={line.atomic}
                    style={{ top: line.box.top, height: line.box.height }} />
                </>
              )}
              {isPdf ? (
                <PdfText key={pdfTry} url={`/api/zetels/${zetelId}/files/${fileId}/pdf`} pageNumber={unit.pageNumber!}
                  zoom={prefs.zoom} onLines={onLines} onFail={onFail} />
              ) : (
                <MarkdownText key={unit.unit} html={unit.html ?? ''} zoom={prefs.zoom} onLines={onLines} />
              )}
            </div>
          </div>
          <div className="reader-toast" role="status">{notice && <p>{notice}</p>}</div>
        </div>
        <aside className={`reader-side${visual ? ' reader-side--visual' : ''}`} aria-label="Visual do trecho">
          <VisualStage cue={visual} assets={`${url}/assets`} playing={playing} onInteract={pause} onResume={resumeFromScene}
            label={script && script.status !== 'none' ? unit.label : 'Este material ainda não tem roteiro'} />
          {scriptNotice && <p className="reader-script-notice" role="status">{scriptNotice}</p>}
        </aside>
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
