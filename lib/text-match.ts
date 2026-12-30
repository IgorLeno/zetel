/** Comparação de trechos com o texto das páginas. Puro: servidor e leitor usam a mesma regra. */

const WHITESPACE = /\s/;
const HYPHENS = new Set(['-', '\u2010']);

/**
 * Forma de comparação (D5): ignora espaços e quebras, soft hyphen e o hífen de
 * fim de linha (`entro-\npia` ≡ `entropia`). A tolerância a espaços é segura
 * porque o texto usado é sempre o recorte do servidor. `map[i]` é o índice em
 * `text` do i-ésimo caractere normalizado.
 */
export function comparisonForm(text: string, foldCase = false): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (WHITESPACE.test(ch) || ch === '\u00AD') continue;
    if (HYPHENS.has(ch)) {
      let j = i + 1;
      let sawNewline = false;
      while (j < text.length && WHITESPACE.test(text[j])) {
        if (text[j] === '\n' || text[j] === '\r') sawNewline = true;
        j++;
      }
      if (sawNewline) continue;
    }
    const out = foldCase ? ch.toLowerCase() : ch;
    norm += out;
    // A minúscula pode ter mais de uma unidade (`İ`): todas apontam para `i`.
    for (let k = 0; k < out.length; k++) map.push(i);
  }
  return { norm, map };
}

/**
 * Forma usada pelas âncoras. Todo hífen vira soft hyphen, que é ignorado: no
 * fim da linha não dá para saber se `tornou-\nse` tem hífen próprio.
 */
export function quoteForm(text: string): { norm: string; map: number[] } {
  return comparisonForm(text.replace(/[-\u2010\u2011]/g, '\u00AD'), true);
}

/** Formas do trecho a procurar: o texto de um Markdown pode vir com acentos decompostos. */
export function quoteNeedles(quote: string): string[] {
  const forms = ['NFC', 'NFD'].map((form) => quoteForm(quote.normalize(form)).norm);
  return [...new Set(forms)].filter(Boolean);
}

/** Até `limit` ocorrências do trecho, em ordem, com offsets no texto que gerou `hay`. */
export function quoteMatches(
  hay: ReturnType<typeof quoteForm>,
  needles: string[],
  limit = Infinity,
): { start: number; end: number }[] {
  const matches: { start: number; end: number }[] = [];
  for (const needle of needles) {
    let i = hay.norm.indexOf(needle);
    while (i !== -1 && matches.length < limit) {
      matches.push({ start: hay.map[i], end: hay.map[i + needle.length - 1] + 1 });
      i = hay.norm.indexOf(needle, i + needle.length);
    }
    if (matches.length) break;
  }
  return matches;
}

export function findQuote(
  text: string,
  quote: string,
  occurrence = 1,
): { start: number; end: number } | null {
  return quoteMatches(quoteForm(text), quoteNeedles(quote))[occurrence - 1] ?? null;
}

export function countQuote(text: string, quote: string): number {
  return quoteMatches(quoteForm(text), quoteNeedles(quote)).length;
}
