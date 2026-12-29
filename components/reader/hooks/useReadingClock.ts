import { useEffect, useRef } from 'react';
import { lineSeconds } from '@/lib/reader-core';
import type { ReaderLine } from '@/types/study-reader';

/** Unidade sem nenhuma linha (só imagem que falhou, página em branco): espera e segue. */
const EMPTY_UNIT_S = 4;

/** Avança a leitura no ritmo pedido: um `setTimeout` por linha; pausar cancela. */
export function useReadingClock({ lines, k, wpm, playing, onLineRead }: {
  lines: ReaderLine[];
  k: number;
  wpm: number;
  playing: boolean;
  onLineRead(k: number): void;
}): void {
  const onRead = useRef(onLineRead);
  useEffect(() => {
    onRead.current = onLineRead;
  });

  useEffect(() => {
    if (!playing) return;
    const seconds = lines[k] ? lineSeconds(lines[k], lines[k + 1] ?? null, wpm) : EMPTY_UNIT_S;
    const timer = setTimeout(() => onRead.current(k), seconds * 1000);
    return () => clearTimeout(timer);
  }, [lines, k, wpm, playing]);
}
