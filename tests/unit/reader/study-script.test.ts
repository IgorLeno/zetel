import { describe, expect, it } from 'vitest';
import { parseStudyScript, resolveScript, type StudyScript } from '@/lib/study-script';
import { countQuote, findQuote } from '@/lib/text-match';

const PAGE_43 =
  'A pressão constante, o calor trocado é\nigual à variação de sua entalpia. A entro-\npia tornou-\nse central.';
const PAGE_44 = 'Reações exotérmicas liberam calor para a vizinhança. O calor latente muda a fase.';

const pdfUnit = (pageNumber: number, contentText: string) => ({
  unit: `p${pageNumber}`,
  label: `Página ${pageNumber}`,
  contentText,
  pageIndex: null,
  pageNumber,
});
const mdUnit = (unit: string, contentText: string) => ({ unit, label: unit, contentText, pageIndex: 0, pageNumber: null });

const HASH = 'a'.repeat(64);
const pdf = { filename: 'termo.pdf', contentHash: HASH, units: [pdfUnit(43, PAGE_43), pdfUnit(44, PAGE_44)] };

/** Exemplo de §7.2 do desenho, com trechos reais; cada chamada devolve uma cópia. */
const example = () => ({
  schema: 'zetel.roteiro/1',
  revision: 3,
  source: { file: 'termo.pdf', content_hash: HASH },
  concepts: [
    {
      id: 'entalpia',
      name: 'Entalpia',
      aliases: ['H'],
      definitions: [
        { origin: 'fonte', short: 'Calor a pressão constante.', at: { page: 43, quote: 'variação de sua entalpia' } },
        { origin: 'ia', short: 'Conteúdo de calor.', long: 'Função de estado H = U + pV.' },
      ],
    },
    { id: 'calor-latente', name: 'Calor latente', aliases: [], definitions: [{ origin: 'ia', short: 'Muda a fase.' }] },
  ],
  cues: [
    {
      id: 'v01',
      type: 'visual',
      start: { page: 43, quote: 'A pressão constante, o calor' },
      end: { page: 44, quote: 'liberam calor para a vizinhança' },
      kind: 'scene',
      asset: 'cenas/v01.html',
      alt: 'Curva de energia',
      purpose: 'Mostrar que só importam início e fim',
    },
    {
      id: 'q01',
      type: 'question',
      at: { page: 43, quote: 'igual à variação de sua entalpia' },
      level: 'essencial',
      concept: 'entalpia',
      prompt: 'Por que "a pressão constante"?',
      expected: ['Sem trabalho além de pV'],
      reference_answer: 'Porque só então q = ΔH.',
      retry_prompt: 'E a volume constante?',
    },
    { id: 'd01', type: 'definition', at: { page: 44, quote: 'O calor latente' }, level: 'normal', concept: 'calor-latente' },
  ] as Record<string, unknown>[],
});

const errorsOf = (raw: unknown): string[] => {
  const result = parseStudyScript(raw);
  return 'errors' in result ? result.errors : [];
};
const parsed = (raw: unknown = example()): StudyScript => {
  const result = parseStudyScript(raw);
  if ('errors' in result) throw new Error(result.errors.join('\n'));
  return result.script;
};
/** Exemplo com campos trocados no item `index`. */
const withCue = (index: number, patch: Record<string, unknown>) => {
  const raw = example();
  Object.assign(raw.cues[index], patch);
  return raw;
};

describe('findQuote', () => {
  it('ignora caixa, hifenização e quebra de linha, com offsets do texto original', () => {
    expect(findQuote('A entro-\npia cresce', 'ENTROPIA cresce')).toEqual({ start: 2, end: 19 });
    expect(findQuote('o calor e o calor', 'o calor', 2)).toEqual({ start: 10, end: 17 });
    expect(findQuote('o calor e o calor', 'o calor', 3)).toBeNull();
    expect(findQuote('energia', 'entalpia')).toBeNull();
    expect(findQuote('energia', ' - ')).toBeNull();
    expect(countQuote('o calor e o\ncalor', 'O  calor')).toBe(2);
  });

  it('acha palavra com hífen próprio partida no fim da linha', () => {
    expect(findQuote('isso tornou-\nse central', 'tornou-se central')).toEqual({ start: 5, end: 23 });
    expect(findQuote('isso tornou\u2011se central', 'tornou-se central')).toEqual({ start: 5, end: 22 });
  });

  it('mantém os offsets quando a minúscula muda de tamanho e quando o acento é decomposto', () => {
    expect(findQuote('İİ entropia', 'entropia')).toEqual({ start: 3, end: 11 });
    const text = 'A pressão sobe'.normalize('NFD');
    const found = findQuote(text, 'Pressão')!;
    expect(text.slice(found.start, found.end).normalize('NFC')).toBe('pressão');
  });
});

describe('parseStudyScript', () => {
  it('aceita o exemplo do desenho', () => {
    expect(parsed()).toEqual(example());
  });

  it('descarta campos desconhecidos', () => {
    const raw = JSON.parse(
      JSON.stringify(example()).replace('"id":"v01"', '"id":"v01","reference_answer":"x","__proto__":{"level":"extra"}'),
    );
    expect(parsed(raw)).toEqual(example());
  });

  it.each([null, 'texto', [], 42, {}, { schema: 'zetel.roteiro/2' }])('recusa esquema errado: %j', (raw) => {
    expect(errorsOf(raw)).toHaveLength(1);
  });

  it('não lança com tipos trocados em qualquer campo', () => {
    for (const junk of [null, 1, 'x', [], [null], {}, { page: '1' }]) {
      for (const key of ['revision', 'source', 'concepts', 'cues']) {
        expect(() => parseStudyScript({ ...example(), [key]: junk })).not.toThrow();
      }
      for (const i of [0, 1, 2]) {
        for (const key of Object.keys(example().cues[i])) {
          expect(() => parseStudyScript(withCue(i, { [key]: junk }))).not.toThrow();
        }
      }
    }
  });

  it('recusa id repetido', () => {
    expect(errorsOf(withCue(2, { id: 'q01' }))).toEqual([expect.stringMatching(/^q01: .*repetido/)]);
  });

  it.each(['conceito-que-falta', 'constructor'])('recusa conceito inexistente: %s', (concept) => {
    expect(errorsOf(withCue(1, { concept }))).toEqual([expect.stringMatching(/^q01: .*conceito/)]);
  });

  it('recusa figure sem credit', () => {
    const figure = { kind: 'figure', asset: 'imagens/v01.png' };
    expect(errorsOf(withCue(0, figure))).toEqual([expect.stringMatching(/^v01: .*credit/)]);
    expect(errorsOf(withCue(0, { ...figure, credit: 'p. 43' }))).toEqual([]);
  });

  it.each(['../x.html', 'cenas/../x.html', '/etc/passwd', 'cenas/x.svg', 'imagens/x.png', 'cenas/x.html\n'])(
    'recusa asset fora do formato: %j',
    (asset) => {
      expect(errorsOf(withCue(0, { asset }))).toEqual([expect.stringMatching(/^v01: .*asset/)]);
    },
  );

  it('recusa textos, trechos, ids e quantidades fora dos limites', () => {
    expect(errorsOf(withCue(1, { prompt: 'x'.repeat(4001) }))).toHaveLength(1);
    expect(errorsOf(withCue(1, { at: { page: 43, quote: 'curto' } }))).toHaveLength(1);
    expect(errorsOf(withCue(1, { at: { page: 43, quote: 'x'.repeat(401) } }))).toHaveLength(1);
    expect(errorsOf(withCue(1, { at: { page: 43, anchor: 'a', quote: 'trecho válido' } }))).toHaveLength(1);
    expect(errorsOf(withCue(1, { id: 'Q 01' }))).toHaveLength(1);
    const raw = example();
    raw.cues = Array.from({ length: 2001 }, (_, i) => ({ ...raw.cues[2], id: `d${i}` }));
    expect(errorsOf(raw)).toHaveLength(1);
    // O teto de definições é do roteiro inteiro, não de cada conceito.
    const many = example();
    many.concepts[1].definitions = Array(1998).fill({ origin: 'ia', short: 'x', long: 'x' });
    expect(errorsOf(many)).toEqual([]);
    many.concepts[1].definitions.push({ origin: 'ia', short: 'x', long: 'x' });
    expect(errorsOf(many)).toHaveLength(1);
  });

  it('recusa item de definição cujo conceito não tem definição', () => {
    const raw = example();
    raw.concepts[1].definitions = [];
    expect(errorsOf(raw)).toEqual([expect.stringMatching(/^d01: /)]);
  });
});

describe('resolveScript', () => {
  it('resolve os lugares em contentText, sem avisos', () => {
    const { cues, lost, errors, warnings } = resolveScript(parsed(), pdf);
    expect({ lost, errors, warnings }).toEqual({ lost: [], errors: [], warnings: [] });
    expect(cues.map((c) => c.cue.id)).toEqual(['v01', 'q01', 'd01']);
    expect(cues[0].from).toEqual({ unit: 'p43', start: 0, end: 28 });
    expect(PAGE_44.slice(cues[0].to!.start, cues[0].to!.end)).toBe('liberam calor para a vizinhança');
    expect(PAGE_43.slice(cues[1].from.start, cues[1].from.end)).toBe('igual à variação de sua entalpia');
    expect(cues[1].to).toBeNull();
  });

  it('tira de cues o item cujo trecho se perdeu', () => {
    const { cues, lost, errors, warnings } = resolveScript(
      parsed(withCue(1, { at: { page: 43, quote: 'trecho que não existe' } })),
      pdf,
    );
    expect(lost).toEqual(['q01']);
    expect(cues.map((c) => c.cue.id)).toEqual(['v01', 'd01']);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([expect.stringMatching(/^q01: /)]);
  });

  it('perde o visual inteiro quando só o fim se perdeu', () => {
    const raw = withCue(0, { end: { page: 99, quote: 'liberam calor' } });
    expect(resolveScript(parsed(raw), pdf).lost).toEqual(['v01']);
  });

  it('avisa trecho de definição perdido sem contar como item', () => {
    const raw = example();
    Object.assign(raw.concepts[0].definitions[0], { at: { page: 43, quote: 'trecho que não existe' } });
    const { lost, warnings } = resolveScript(parsed(raw), pdf);
    expect(lost).toEqual([]);
    expect(warnings).toEqual([expect.stringMatching(/^entalpia: /)]);
  });

  it('usa a primeira ocorrência com aviso, ou a pedida sem aviso', () => {
    const source = { ...pdf, units: [pdfUnit(43, `${PAGE_43}\n${PAGE_43}`), pdf.units[1]] };
    const raw = example();
    raw.concepts[0].definitions.shift();
    raw.cues = [raw.cues[1]];
    const first = resolveScript(parsed(raw), source);
    expect(first.cues[0].from.start).toBe(PAGE_43.indexOf('igual'));
    expect(first.warnings).toEqual([expect.stringMatching(/^q01: .*2 vezes/)]);

    raw.cues[0].at = { page: 43, quote: 'igual à variação de sua entalpia', occurrence: 2 };
    const second = resolveScript(parsed(raw), source);
    expect(second.cues[0].from.start).toBe(PAGE_43.length + 1 + PAGE_43.indexOf('igual'));
    expect(second.warnings).toEqual([]);
  });

  it('avisa hash diferente e recusa outro arquivo', () => {
    const changed = resolveScript(parsed(), { ...pdf, contentHash: 'b'.repeat(64) });
    expect(changed.errors).toEqual([]);
    expect(changed.warnings).toEqual([expect.stringContaining('mudou')]);
    expect(resolveScript(parsed(), { ...pdf, filename: 'outro.pdf' }).errors).toHaveLength(1);
  });

  it('avisa 601 palavras sem interrupção, e não 600', () => {
    const raw = example();
    raw.concepts[0].definitions.shift();
    raw.cues = [{ ...raw.cues[1], at: { page: 1, quote: 'fim do bloco' } }];
    const warningsFor = (words: number) =>
      resolveScript(parsed(raw), { ...pdf, units: [pdfUnit(1, `${'palavra '.repeat(words - 3)}fim do bloco`)] }).warnings;
    expect(warningsFor(600)).toEqual([]);
    expect(warningsFor(601)).toEqual([expect.stringMatching(/^q01: 601 palavras/)]);
    raw.cues = [];
    expect(warningsFor(601)).toEqual([expect.stringContaining('601 palavras')]);
  });

  describe('visuais', () => {
    const at = (page: number, quote: string) => ({ page, quote });
    const errorsWith = (first: Record<string, unknown>, second: Record<string, unknown>) => {
      const raw = example();
      // Ordem do arquivo invertida: o que vale é a posição no texto.
      raw.cues = [{ ...raw.cues[0], id: 'v02', ...second }, { ...raw.cues[0], ...first }];
      return resolveScript(parsed(raw), pdf).errors;
    };

    it('recusa sobrepostos', () => {
      expect(errorsWith({}, { start: at(44, 'Reações exotérmicas') })).toEqual([
        expect.stringMatching(/^v02: .*v01/),
      ]);
      expect(errorsWith({ end: undefined }, { end: undefined })).toHaveLength(1);
    });

    it('aceita em sequência; sem end, termina no início do próximo', () => {
      const next = { start: at(44, 'O calor latente'), end: undefined };
      expect(errorsWith({}, next)).toEqual([]);
      expect(errorsWith({ end: undefined }, { start: at(43, 'igual à variação') })).toEqual([]);
    });

    it('recusa fim antes do começo', () => {
      const raw = withCue(0, { start: at(44, 'O calor latente'), end: at(43, 'igual à variação') });
      expect(resolveScript(parsed(raw), pdf).errors).toEqual([expect.stringMatching(/^v01: /)]);
    });
  });

  describe('anchor de Markdown', () => {
    const resolveAt = (at: Record<string, unknown>, units: ReturnType<typeof mdUnit>[]) => {
      const raw = example();
      raw.concepts[0].definitions.shift();
      raw.cues = [{ ...raw.cues[1], at }];
      return resolveScript(parsed(raw), { ...pdf, units });
    };
    const units = [mdUnit('doc--um', 'Texto repetido aqui.'), mdUnit('doc--dois', 'Texto repetido e trecho único.')];

    it('procura no arquivo inteiro quando o anchor sumiu e só aceita resultado único', () => {
      expect(resolveAt({ anchor: 'sumiu', quote: 'trecho único' }, units).cues[0].from.unit).toBe('doc--dois');
      expect(resolveAt({ anchor: 'sumiu', quote: 'Texto repetido' }, units).lost).toEqual(['q01']);
      expect(resolveAt({ anchor: 'sumiu', quote: 'trecho único', occurrence: 2 }, units).lost).toEqual(['q01']);
    });

    it('não procura fora da seção quando o anchor existe', () => {
      expect(resolveAt({ anchor: 'doc--um', quote: 'trecho único' }, units).lost).toEqual(['q01']);
    });

    it('page não vale em Markdown', () => {
      expect(resolveAt({ page: 3, quote: 'trecho único' }, [mdUnit('p3', 'trecho único')]).lost).toEqual(['q01']);
    });
  });
});
