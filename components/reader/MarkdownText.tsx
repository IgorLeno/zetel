'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import 'katex/dist/katex.min.css';
import { groupWords, type MeasuredWord } from '@/lib/reader-lines';
import type { Box, ReaderLine } from '@/types/study-reader';

export interface TextViewProps {
  zoom: number;
  onLines(lines: ReaderLine[]): void;
}

const ATOMIC = '.katex-display, .table-wrap, .code-block, pre, img';
const BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, .img-placeholder';

/** Palavras do texto com a caixa de cada uma, relativa a `root`. */
function measureWords(root: HTMLElement): MeasuredWord[] {
  const origin = root.getBoundingClientRect();
  const words: MeasuredWord[] = [];
  const blocks = new Map<Element, number>();
  // Pontuação colada depois de negrito ou link continua a palavra anterior.
  let glue = false;

  const add = (text: string, rects: DOMRect[], from: Element, atomic = false) => {
    if (!rects.length) return; // display: none
    const top = Math.min(...rects.map((r) => r.top));
    const left = Math.min(...rects.map((r) => r.left));
    const box: Box = {
      top: top - origin.top,
      left: left - origin.left,
      width: Math.max(...rects.map((r) => r.right)) - left,
      height: Math.max(...rects.map((r) => r.bottom)) - top,
    };
    const owner = from.closest(BLOCK) ?? root;
    if (!blocks.has(owner)) blocks.set(owner, blocks.size);
    words.push({ text, box, block: blocks.get(owner)!, ...(atomic && { atomic }) });
  };

  const visit = (node: Node) => {
    if (node instanceof Text) {
      for (const match of node.data.matchAll(/\S+/g)) {
        const last = words.at(-1);
        if (match.index === 0 && glue && last) {
          last.text += match[0];
          continue;
        }
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        // shortcut: palavra partida em duas linhas conta só na primeira; medir cada pedaço se URLs longas incomodarem
        add(match[0], [...range.getClientRects()].slice(0, 1), node.parentElement!);
      }
      if (node.data) glue = /\S$/.test(node.data);
    } else if (node instanceof Element) {
      const atomic = node.matches(ATOMIC);
      if (atomic || node.matches('.katex')) {
        const isMath = !atomic || node.matches('.katex-display');
        const text = isMath ? '' : node.getAttribute('alt') ?? node.textContent!.trim().replace(/\s+/g, ' ');
        add(text, atomic ? [node.getBoundingClientRect()] : mathRects(node), node, atomic);
        glue = false;
        return;
      }
      if (node.matches(BLOCK)) glue = false;
      node.childNodes.forEach(visit);
      if (node.matches(BLOCK)) glue = false;
    }
  };
  visit(root);
  return words;
}

/** Partes da fórmula em linha que ficam na primeira linha dela; o KaTeX só quebra entre `.base`. */
function mathRects(katex: Element): DOMRect[] {
  const rects = [...katex.querySelectorAll('.katex-html > .base')].map((el) => el.getBoundingClientRect());
  return rects.filter((r) => r.top < rects[0].bottom && r.bottom > rects[0].top);
}

/** Uma seção do Markdown. O HTML vem sanitizado do servidor (`lib/reader-source.ts`). */
export function MarkdownText({ html, zoom, onLines }: TextViewProps & { html: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  // Objeto novo faz o React reescrever o DOM: perderia seleção, foco e imagens a cada linha lida.
  const content = useMemo(() => ({ __html: html }), [html]);

  useLayoutEffect(() => {
    const root = rootRef.current!;
    let live = true;
    const measure = () => {
      if (live) onLines(groupWords(measureWords(root)));
    };
    measure();
    void document.fonts.ready.then(measure);
    // `load` e `error` de imagem não borbulham, mas passam pela captura.
    root.addEventListener('load', measure, true);
    root.addEventListener('error', measure, true);
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => {
      live = false;
      root.removeEventListener('load', measure, true);
      root.removeEventListener('error', measure, true);
      observer.disconnect();
    };
  }, [html, zoom, onLines]);

  return (
    <div
      ref={rootRef}
      className="reader-text"
      data-testid="reader-text"
      style={{ fontSize: `calc(var(--read-size) * ${zoom})` }}
      dangerouslySetInnerHTML={content}
    />
  );
}
