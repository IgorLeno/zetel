export const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden><path d={d} /></svg>;

/** Desenhos usados em mais de um lugar do leitor. */
export const ICONS = {
  question: 'M5.4 5.9a2.6 2.6 0 1 1 3.9 2.3c-.9.5-1.3 1-1.3 1.9M8 12.6v.1',
  again: 'M12.8 8.4a4.8 4.8 0 1 1-1.5-3.9M11.7 2v2.8H8.9',
  book: 'M8 4.4C6.6 3.3 4.7 3 2.5 3.2v8.9c2.2-.2 4.1.1 5.5 1.1 1.4-1 3.3-1.3 5.5-1.1V3.2C11.3 3 9.4 3.3 8 4.4zM8 4.4v8.8',
  spark: 'M8 2.2l1.4 4.4L13.8 8l-4.4 1.4L8 13.8 6.6 9.4 2.2 8l4.4-1.4z',
  pencil: 'M3 13l.8-3L10.7 3l2.3 2.3-7 6.9z',
  acertou: 'M3.6 8.6l3 3 5.8-7',
  parcial: 'M3.4 6.4c1.5-1.5 3.1-1.5 4.6 0s3.1 1.5 4.6 0M3.4 10.4c1.5-1.5 3.1-1.5 4.6 0s3.1 1.5 4.6 0',
  errou: 'M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8',
  nao_sei: 'M3.8 8v.1M8 8v.1M12.2 8v.1',
} as const;
