import { useEffect, useRef, useState } from 'react';
import { mergeReadRanges, type ReadRanges } from '@/lib/reader-core';

const SAVE_EVERY_MS = 5000;
/** Teto de trechos por gravação aceito pela rota; o que sobra vai na seguinte. */
const MAX_RANGES = 200;

/**
 * Guarda no servidor onde a leitura está e o que já foi lido. `unit` é `null` até o material
 * abrir; a primeira posição vista é a de abertura, e só vai ao servidor se a leitura andar.
 */
export function useReadingProgress({ url, unit, word, playing }: {
  url: string;
  unit: string | null;
  word: number;
  playing: boolean;
}): { failed: boolean; markRead(from: number, to: number): void } {
  const [failed, setFailed] = useState(false);
  const state = useRef({
    /** Posição que está no servidor; vazio quando uma falha deixou dúvida. */
    stored: null as string | null,
    unsent: {} as ReadRanges,
    sent: {} as ReadRanges,
    sending: null as AbortController | null,
    again: false,
  });

  /** Uma gravação por vez, para a antiga nunca chegar depois da nova. `leaving`: não há depois para esperar. */
  async function save(leaving = false) {
    const s = state.current;
    if (unit === null) return;
    const place = JSON.stringify([unit, word]);
    s.stored ??= place;
    const all = Object.entries(mergeReadRanges(s.sent, s.unsent))
      .flatMap(([u, ranges]) => ranges.map((range) => [u, range] as const));
    if (place === s.stored && !all.length && !s.sending) return;
    if (s.sending && !leaving) {
      s.again = true;
      return;
    }
    s.sending?.abort();
    const control = new AbortController();
    s.sending = control;
    s.again = false;
    s.sent = group(all.slice(0, MAX_RANGES));
    s.unsent = group(all.slice(MAX_RANGES));

    let ok = false;
    let refused = false;
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit, word, read: s.sent }),
        keepalive: true, // termina mesmo se a página fechar
        signal: control.signal,
      });
      ok = res.ok;
      refused = res.status === 400;
    } catch { /* sem rede: os trechos ficam em `sent` e voltam na próxima */ }
    if (s.sending !== control) return;
    s.sending = null;
    s.stored = ok ? place : '';
    // Recusado: algum trecho é de seção que sumiu, e reenviá-lo barraria todas as próximas.
    if (ok || refused) s.sent = {};
    setFailed(!ok);
    if (s.again) void latest.current();
  }

  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });

  // Abriu, trocou de unidade ou pausou.
  useEffect(() => {
    void latest.current();
  }, [unit, playing]);

  useEffect(() => {
    const timer = setInterval(() => void latest.current(), SAVE_EVERY_MS);
    const onPageHide = () => void latest.current(true);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
      void latest.current(); // saiu do leitor por dentro do app
    };
  }, []);

  function markRead(from: number, to: number) {
    if (unit === null) return;
    state.current.unsent = mergeReadRanges(state.current.unsent, { [unit]: [[from, to]] });
  }

  return { failed, markRead };
}

function group(entries: (readonly [string, [number, number]])[]): ReadRanges {
  const out: ReadRanges = {};
  for (const [unit, range] of entries) (out[unit] ??= []).push(range);
  return out;
}
