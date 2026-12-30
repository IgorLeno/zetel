import type { ReaderSource } from './reader-source';
import { quoteForm, quoteMatches, quoteNeedles } from './text-match';

/**
 * Roteiro de estudo (SPEC-023, §7 do desenho): tipos, validação do JSON e
 * resolução das âncoras. Puro. O arquivo é escrito fora do app, então chega
 * aqui como dado não confiável e sai reconstruído campo a campo.
 */

export type Anchor =
  | { page: number; quote: string; occurrence?: number }
  | { anchor: string; quote: string; occurrence?: number };
export interface Definition {
  origin: 'fonte' | 'ia';
  short: string;
  long?: string;
  at?: Anchor;
}
export interface ScriptConcept {
  id: string;
  name: string;
  aliases: string[];
  definitions: Definition[];
}
export type Level = 'essencial' | 'normal' | 'extra';
export interface VisualCue {
  id: string;
  type: 'visual';
  start: Anchor;
  end?: Anchor;
  kind: 'scene' | 'image' | 'figure';
  /** Caminho relativo à pasta do roteiro. */
  asset: string;
  alt: string;
  purpose: string;
  credit?: string;
}
export interface QuestionCue {
  id: string;
  type: 'question';
  at: Anchor;
  level: Level;
  concept: string;
  prompt: string;
  expected: string[];
  reference_answer: string;
  retry_prompt?: string;
}
export interface DefinitionCue {
  id: string;
  type: 'definition';
  at: Anchor;
  level: Level;
  concept: string;
}
export type Cue = VisualCue | QuestionCue | DefinitionCue;
export interface StudyScript {
  schema: 'zetel.roteiro/1';
  revision: number;
  source: { file: string; content_hash: string };
  concepts: ScriptConcept[];
  cues: Cue[];
}

/** Offsets em `contentText` da unidade. */
export interface Place {
  unit: string;
  start: number;
  end: number;
}
export interface ResolvedCue {
  cue: Cue;
  from: Place;
  /** Lugar de `end`; `null` em interrupções e em visual sem `end`. */
  to: Place | null;
}

const SCHEMA = 'zetel.roteiro/1';
const MAX_ITEMS = 2000;
const MAX_ERRORS = 100;
const MAX_TEXT = 4000;
const MIN_QUOTE = 8;
const MAX_QUOTE = 400;
const MAX_WORDS_WITHOUT_INTERRUPTION = 600;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const ASSET_RE = /^(cenas\/[a-z0-9-]+\.html|imagens\/[a-z0-9-]+\.(png|jpg|webp))$/;

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isPositiveInt = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

/**
 * Leitores de campo. Cada falha vira uma mensagem com o item e devolve um valor
 * neutro: o resultado só é usado quando `errors` termina vazio.
 */
class FieldReader {
  readonly errors: string[] = [];

  fail(where: string, message: string): void {
    if (this.errors.length < MAX_ERRORS) this.errors.push(`${where}: ${message}`);
  }

  text(raw: Raw, key: string, where: string): string {
    const value = raw[key];
    if (typeof value === 'string' && value.trim() && value.length <= MAX_TEXT) return value;
    this.fail(where, `"${key}" precisa ser um texto de 1 a ${MAX_TEXT} caracteres.`);
    return '';
  }

  optionalText(raw: Raw, key: string, where: string): Raw {
    return raw[key] === undefined ? {} : { [key]: this.text(raw, key, where) };
  }

  oneOf<T extends string>(raw: Raw, key: string, options: readonly T[], where: string): T {
    const found = options.find((option) => option === raw[key]);
    if (!found) this.fail(where, `"${key}" precisa ser ${options.join(', ')}.`);
    return found ?? options[0];
  }

  list(raw: Raw, key: string, where: string): unknown[] {
    const value = raw[key];
    if (Array.isArray(value) && value.length <= MAX_ITEMS) return value;
    this.fail(where, `"${key}" precisa ser uma lista de até ${MAX_ITEMS} itens.`);
    return [];
  }

  texts(raw: Raw, key: string, where: string): string[] {
    const items = this.list(raw, key, where);
    if (items.every((item): item is string => typeof item === 'string' && !!item.trim() && item.length <= MAX_TEXT)) {
      return items;
    }
    this.fail(where, `"${key}" só aceita textos de 1 a ${MAX_TEXT} caracteres.`);
    return [];
  }

  anchor(value: unknown, key: string, where: string): Anchor {
    const none = { page: 1, quote: '' };
    if (!isRecord(value)) {
      this.fail(where, `"${key}" precisa ter "page" ou "anchor" e "quote".`);
      return none;
    }
    const { page, anchor, quote, occurrence } = value;
    if (typeof quote !== 'string' || quote.trim().length < MIN_QUOTE || quote.length > MAX_QUOTE) {
      this.fail(where, `o "quote" de "${key}" precisa ter de ${MIN_QUOTE} a ${MAX_QUOTE} caracteres.`);
      return none;
    }
    if (occurrence !== undefined && !isPositiveInt(occurrence)) {
      this.fail(where, `o "occurrence" de "${key}" precisa ser um inteiro a partir de 1.`);
      return none;
    }
    const rest = occurrence === undefined ? { quote } : { quote, occurrence };
    if (isPositiveInt(page) && anchor === undefined) return { page, ...rest };
    if (typeof anchor === 'string' && anchor && anchor.length <= MAX_TEXT && page === undefined) {
      return { anchor, ...rest };
    }
    this.fail(where, `"${key}" precisa ter "page" (PDF) ou "anchor" (Markdown), e só um deles.`);
    return none;
  }

  optionalAnchor(raw: Raw, key: 'at' | 'end', where: string): { at?: Anchor; end?: Anchor } {
    return raw[key] === undefined ? {} : { [key]: this.anchor(raw[key], key, where) };
  }

  /** Id do item; sem id válido, as mensagens usam a posição dele no arquivo. */
  id(raw: Raw, position: string, seen: Set<string>): string {
    const { id } = raw;
    if (typeof id !== 'string' || !ID_RE.test(id)) {
      this.fail(position, '"id" precisa ter de 1 a 64 letras minúsculas, números ou hífens.');
      return position;
    }
    if (seen.has(id)) this.fail(id, 'id repetido.');
    seen.add(id);
    return id;
  }
}

function parseConcept(r: FieldReader, raw: Raw, id: string): ScriptConcept {
  return {
    id,
    name: r.text(raw, 'name', id),
    aliases: r.texts(raw, 'aliases', id),
    definitions: r.list(raw, 'definitions', id).flatMap((item) => {
      if (!isRecord(item)) {
        r.fail(id, 'definição precisa ser um objeto.');
        return [];
      }
      return {
        origin: r.oneOf(item, 'origin', ['fonte', 'ia'], id),
        short: r.text(item, 'short', id),
        ...r.optionalText(item, 'long', id),
        ...r.optionalAnchor(item, 'at', id),
      };
    }),
  };
}

function parseVisual(r: FieldReader, raw: Raw, id: string): VisualCue {
  const kind = r.oneOf(raw, 'kind', ['scene', 'image', 'figure'], id);
  const asset = typeof raw.asset === 'string' && ASSET_RE.test(raw.asset) ? raw.asset : '';
  if (!asset) r.fail(id, '"asset" precisa ser cenas/<nome>.html ou imagens/<nome>.png, .jpg ou .webp.');
  else if (asset.startsWith('cenas/') !== (kind === 'scene')) {
    r.fail(id, '"asset" de scene fica em cenas/; o de image e figure, em imagens/.');
  }
  if (kind === 'figure' && raw.credit === undefined) {
    r.fail(id, 'figure exige "credit" com a página de origem.');
  }
  return {
    id,
    type: 'visual',
    start: r.anchor(raw.start, 'start', id),
    ...r.optionalAnchor(raw, 'end', id),
    kind,
    asset,
    alt: r.text(raw, 'alt', id),
    purpose: r.text(raw, 'purpose', id),
    ...r.optionalText(raw, 'credit', id),
  };
}

function parseInterruption(
  r: FieldReader,
  raw: Raw,
  id: string,
  type: 'question' | 'definition',
  concepts: Map<string, ScriptConcept>,
): QuestionCue | DefinitionCue {
  const concept = r.text(raw, 'concept', id);
  const known = concepts.get(concept);
  if (concept && !known) r.fail(id, 'conceito inexistente em "concepts".');
  const base = {
    id,
    at: r.anchor(raw.at, 'at', id),
    level: r.oneOf(raw, 'level', ['essencial', 'normal', 'extra'], id),
    concept,
  };
  if (type === 'definition') {
    if (known?.definitions.length === 0) r.fail(id, 'o conceito não tem nenhuma definição para mostrar.');
    return { ...base, type };
  }
  const expected = r.texts(raw, 'expected', id);
  if (Array.isArray(raw.expected) && raw.expected.length === 0) r.fail(id, '"expected" está vazio.');
  return {
    ...base,
    type,
    prompt: r.text(raw, 'prompt', id),
    expected,
    reference_answer: r.text(raw, 'reference_answer', id),
    ...r.optionalText(raw, 'retry_prompt', id),
  };
}

/** Confere a forma do JSON. As mensagens não repetem conteúdo do arquivo, só ids válidos. */
export function parseStudyScript(raw: unknown): { script: StudyScript } | { errors: string[] } {
  if (!isRecord(raw) || raw.schema !== SCHEMA) {
    return { errors: [`roteiro: "schema" precisa ser "${SCHEMA}".`] };
  }
  const r = new FieldReader();
  if (!isPositiveInt(raw.revision)) r.fail('roteiro', '"revision" precisa ser um inteiro a partir de 1.');
  const source = isRecord(raw.source) ? raw.source : {};

  const conceptIds = new Set<string>();
  const concepts = r.list(raw, 'concepts', 'roteiro').flatMap((item, i) => {
    const position = `concepts[${i}]`;
    if (isRecord(item)) return parseConcept(r, item, r.id(item, position, conceptIds));
    r.fail(position, 'precisa ser um objeto.');
    return [];
  });
  // Cada definição pode ter âncora a procurar: o teto vale para o roteiro inteiro.
  if (concepts.reduce((sum, concept) => sum + concept.definitions.length, 0) > MAX_ITEMS) {
    r.fail('roteiro', `"concepts" passa de ${MAX_ITEMS} definições no total.`);
  }
  const byId = new Map(concepts.map((concept) => [concept.id, concept]));

  const cueIds = new Set<string>();
  const cues = r.list(raw, 'cues', 'roteiro').flatMap((item, i): Cue | [] => {
    const position = `cues[${i}]`;
    if (!isRecord(item)) {
      r.fail(position, 'precisa ser um objeto.');
      return [];
    }
    const id = r.id(item, position, cueIds);
    if (item.type === 'visual') return parseVisual(r, item, id);
    if (item.type === 'question' || item.type === 'definition') {
      return parseInterruption(r, item, id, item.type, byId);
    }
    r.fail(id, '"type" precisa ser visual, question ou definition.');
    return [];
  });

  const script: StudyScript = {
    schema: SCHEMA,
    revision: raw.revision as number,
    source: {
      file: r.text(source, 'file', 'source'),
      content_hash: r.text(source, 'content_hash', 'source'),
    },
    concepts,
    cues,
  };
  return r.errors.length ? { errors: r.errors } : { script };
}

const wordStarts = (text: string): number[] => Array.from(text.matchAll(/\S+/g), (match) => match.index);

/** Acha o lugar de cada item no texto e confere o que depende dele (§7.3 a §7.5). */
export function resolveScript(
  script: StudyScript,
  source: Pick<ReaderSource, 'filename' | 'contentHash' | 'units'>,
): { cues: ResolvedCue[]; lost: string[]; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lost: string[] = [];
  const cues: ResolvedCue[] = [];
  const { units } = source;

  if (script.source.file.normalize('NFC') !== source.filename.normalize('NFC')) {
    errors.push('source: "file" não é o nome deste arquivo.');
  }
  if (script.source.content_hash !== source.contentHash) {
    warnings.push('source: o arquivo mudou desde que o roteiro foi feito ("content_hash" diferente).');
  }

  const order = new Map(units.map((unit, i) => [unit.unit, i]));
  // O roteiro pode ter 2.000 itens: normaliza cada unidade uma vez só.
  const forms: ReturnType<typeof quoteForm>[] = [];
  const placesIn = (i: number, needles: string[], limit?: number): Place[] => {
    forms[i] ??= quoteForm(units[i].contentText);
    return quoteMatches(forms[i], needles, limit).map((match) => ({ unit: units[i].unit, ...match }));
  };

  const locate = (at: Anchor, where: string): Place | null => {
    const isPage = 'page' in at;
    const needles = quoteNeedles(at.quote);
    const i = order.get(isPage ? `p${at.page}` : at.anchor);
    let places: Place[] = [];
    if (i !== undefined && (units[i].pageNumber !== null) === isPage) {
      places = placesIn(i, needles);
      if (places.length > 1 && at.occurrence === undefined) {
        warnings.push(`${where}: o trecho aparece ${places.length} vezes; vale a primeira. Use "occurrence".`);
      }
    } else if (!isPage) {
      // O anchor pode mudar com a ordem das fontes: só um resultado único é seguro.
      for (let n = 0; n < units.length && places.length < 2; n++) {
        if (units[n].pageNumber === null) places.push(...placesIn(n, needles, 2));
      }
      if (places.length > 1) places = [];
    }
    const place = places[(at.occurrence ?? 1) - 1];
    if (!place) warnings.push(`${where}: trecho não encontrado.`);
    return place ?? null;
  };

  for (const concept of script.concepts) {
    for (const { at } of concept.definitions) if (at) locate(at, concept.id);
  }
  for (const cue of script.cues) {
    const end = cue.type === 'visual' ? cue.end : undefined;
    const from = locate(cue.type === 'visual' ? cue.start : cue.at, cue.id);
    const to = from && end ? locate(end, cue.id) : null;
    if (from && (to || !end)) cues.push({ cue, from, to });
    else lost.push(cue.id);
  }

  // Ordem de leitura num número só: nenhuma unidade chega a 1e9 caracteres.
  const rank = (unit: string, offset: number) => order.get(unit)! * 1e9 + offset;

  const visuals = cues
    .filter(({ cue }) => cue.type === 'visual')
    .map(({ cue, from, to }) => ({
      id: cue.id,
      start: rank(from.unit, from.start),
      // Sem `end`, termina onde o próximo começa: só conflita com outro no mesmo ponto.
      end: to ? rank(to.unit, to.end) : rank(from.unit, from.start) + 1,
      inverted: to !== null && rank(to.unit, to.start) < rank(from.unit, from.start),
    }))
    .sort((a, b) => a.start - b.start);
  let last: (typeof visuals)[number] | undefined;
  for (const visual of visuals) {
    if (visual.inverted) errors.push(`${visual.id}: o visual termina antes de começar.`);
    if (last && visual.start < last.end) errors.push(`${visual.id}: visual sobreposto a ${last.id}.`);
    if (!last || visual.end > last.end) last = visual;
  }

  const starts = units.map((unit) => wordStarts(unit.contentText));
  const wordsBefore: number[] = [];
  let total = 0;
  for (const words of starts) {
    wordsBefore.push(total);
    total += words.length;
  }
  const stops = cues
    .filter(({ cue }) => cue.type !== 'visual')
    .map(({ cue, from }) => {
      const i = order.get(from.unit)!;
      const after = starts[i].findIndex((start) => start >= from.end);
      return { id: cue.id, word: wordsBefore[i] + (after === -1 ? starts[i].length : after) };
    })
    .sort((a, b) => a.word - b.word);
  let previous = { id: 'roteiro', word: 0 };
  for (const stop of stops) {
    const gap = stop.word - previous.word;
    if (gap > MAX_WORDS_WITHOUT_INTERRUPTION) warnings.push(`${stop.id}: ${gap} palavras sem interrupção antes deste item.`);
    previous = stop;
  }
  if (total - previous.word > MAX_WORDS_WITHOUT_INTERRUPTION) {
    warnings.push(`${previous.id}: ${total - previous.word} palavras sem interrupção até o fim do material.`);
  }

  return { cues, lost, errors, warnings };
}
