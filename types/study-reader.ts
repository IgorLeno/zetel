export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ReaderLine {
  box: Box;
  text: string;
  words: number;
  /** Índice da 1ª palavra na unidade. */
  wordStart: number;
  /** Abre parágrafo. */
  para: boolean;
  /** Fórmula em bloco, tabela, código ou imagem. */
  atomic?: boolean;
}

export interface ReaderPosition {
  unit: string;
  word: number;
}
