'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { loadPdfJs } from '@/lib/pdfjs-client';
import { groupPdfItems, type PdfItem } from '@/lib/reader-lines';
import type { TextViewProps } from './MarkdownText';

/** Largura da página no zoom 100%, quando a janela comporta. */
const PAGE_WIDTH = 860;
/** m[5] é a linha de base: parte da altura fica abaixo dela, senão a faixa corta "g" e "p". */
const DESCENT = 0.2;
/** shortcut: teto de pixels do canvas, abaixo do limite dos navegadores; desenhar em blocos se página gigante sair borrada */
const MAX_PIXELS = 64e6;
const MAX_SIDE = 32_000;

/** Uma página do PDF. Só chama `onLines` com a página já desenhada; `[]` = página sem texto. */
export function PdfText({ url, pageNumber, zoom, onLines, onFail }: TextViewProps & {
  url: string;
  pageNumber: number;
  /** O documento ou a página não abriu. */
  onFail(): void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Promise<PDFDocumentProxy> | null>(null);
  const [room, setRoom] = useState(0);
  const [ratio, setRatio] = useState(1);

  useEffect(() => {
    let live = true;
    let task: PDFDocumentLoadingTask | undefined;
    const opening = loadPdfJs().then((pdfjs) => {
      if (!live) throw new Error('leitor fechado');
      task = pdfjs.getDocument({
        url,
        enableXfa: false,
        isOffscreenCanvasSupported: false,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
      });
      return task.promise;
    });
    opening.catch(() => { /* quem espera pela página mostra o erro */ });
    setDoc(opening);
    return () => {
      live = false;
      // Libera documento e requisições; o worker compartilhado continua vivo.
      void task?.destroy();
    };
  }, [url]);

  // A página cabe na largura visível, não na dela mesma: com zoom, a sobra rola para o lado.
  useLayoutEffect(() => {
    const view = rootRef.current!.closest('.reader-scroll')!;
    const measure = () => setRoom(view.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const update = () => setRatio(devicePixelRatio);
    update();
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [ratio]);

  useEffect(() => {
    if (!doc || !room) return;
    let live = true;
    let drawing: RenderTask | undefined;
    const show = async () => {
      const [{ Util }, pdf] = await Promise.all([loadPdfJs(), doc]);
      const page = await pdf.getPage(pageNumber);
      // Mesmas opções de `lib/pdf-service.ts`: o texto precisa coincidir com `pdf_pages`.
      const content = await page.getTextContent({ includeMarkedContent: false });
      if (!live) return;
      const fit = Math.min(room, PAGE_WIDTH) / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale: fit * zoom });
      const { width, height } = viewport;
      const density = Math.min(ratio, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / Math.max(width, height));

      const items: PdfItem[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const m = Util.transform(viewport.transform, item.transform) as number[];
        const size = Math.hypot(m[2], m[3]);
        items.push({
          str: item.str,
          hasEOL: item.hasEOL,
          box: { top: m[5] - (1 - DESCENT) * size, left: m[4], width: item.width * viewport.scale, height: size },
        });
      }
      const lines = groupPdfItems(items);

      // Desenha fora da tela e troca pronto: a página anterior fica até lá, sem piscar.
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(width * density);
      canvas.height = Math.floor(height * density);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.textContent = lines.map((l) => l.text).join('\n'); // o que o leitor de tela lê
      drawing = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      await drawing.promise;
      if (!live) return;
      page.cleanup();
      rootRef.current!.replaceChildren(canvas);
      // No mesmo quadro da troca: a faixa nunca fica sobre a página ou o zoom anterior.
      flushSync(() => onLines(lines));
    };
    show().catch(() => {
      if (!live) return;
      rootRef.current!.replaceChildren();
      onFail();
    });
    return () => {
      live = false;
      drawing?.cancel();
    };
  }, [doc, pageNumber, room, ratio, zoom, onLines, onFail]);

  return <div ref={rootRef} className="reader-pdf" data-testid="reader-pdf" />;
}
