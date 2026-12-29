# Estudo ativo, entrega 1: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o Igor lê um PDF ou Markdown no ritmo do BookTrack, vê o visual do trecho ao lado, é interrompido por perguntas e definições, e retoma no dia seguinte.

**Architecture:** o servidor entrega o texto em *unidades* (página do PDF ou seção do Markdown) e o roteiro já validado. O navegador mede as linhas da unidade aberta e toca a leitura uma unidade por vez, como o BookTrack faz com páginas. As regras (ritmo, âncoras, interrupções, volta de conceito) são funções puras; progresso e respostas ficam no SQLite.

**Tech Stack:** Next.js 15, React 19, TypeScript strict, better-sqlite3, pdfjs-dist 6, remark/rehype, Vitest (ambiente `node`), Playwright com Chrome do sistema.

**Spec:** `docs/superpowers/specs/2026-12-29-estudo-ativo-design.md` (§ abaixo = seção dela). Em divergência, ela prevalece.

## Antes da tarefa 1

- [ ] SPEC-023 (`.agent/specs/SPEC-023-active-study-reader/`) aprovada pelo Igor. O agente não aprova por ele.
- [ ] Confirmar que nenhuma tarefa da SPEC-022 está em andamento: ela também altera `ZetelWorkspace`.
- [ ] As mudanças não commitadas em `lib/curation-service.ts`, `lib/study-guide-service.ts`, seus dois testes e `SPEC-022/state.json` são do Igor. Não incluí-las em commits; usar sempre `git add` com caminhos.

## Global Constraints

- Uma tarefa por agente, em ordem, pelo ciclo do `agentctl`. Com gates verdes e revisão PASS: commit, push normal para `main` e sessão fechada antes da próxima. Nunca force-push.
- Este arquivo não é editado durante a execução: a SPEC-023 fixa o hash dele. O progresso fica em `state.json`; as caixas abaixo são só roteiro.
- Nenhuma dependência nova de runtime. Só `tsx` como dependência de desenvolvimento (tarefa 6).
- Logs só com IDs, contagens, modelo e status. Nunca texto, pergunta, resposta, resumo ou nome de arquivo.
- O servidor lê texto, pergunta e resposta de referência pelos próprios dados. Texto do cliente é só candidato.
- Cenas: iframe `sandbox="allow-scripts"`, nunca `allow-same-origin`, sem rede.
- Notas e conceitos só vão ao vault com clique do Igor.
- Interface em português do Brasil. Cores, fontes e raios vêm das variáveis de `app/globals.css`.
- Toda rota nova: `runtime = 'nodejs'`, arquivo conferido por `zetel_id`, 404 genérico para ID alheio, inexistente ou na lixeira.
- Testes ficam em `tests/**/*.test.ts` (componentes via `createElement`, sem `.tsx`). OpenRouter sempre simulada.
- Antes de cada commit: testes focados, `pnpm typecheck` e `git diff --check`. Tarefas FULL também rodam `pnpm test:ci`, `pnpm test:coverage` e `pnpm build`.
- `pnpm build` quebra um `next dev` em execução no mesmo diretório: conferir antes.
- Mensagens de commit terminam com a linha de coautoria em vigor na sessão.

## Review Focus

1. **Página do PDF em branco ou só com imagem no meio do livro:** a leitura espera 4 s e avança; não trava. (Tarefa 4)
2. **Janela redimensionada ou zoom durante a leitura:** a faixa continua na mesma palavra. (Tarefa 3)
3. **Frase da âncora repetida na página ou hifenizada no fim da linha:** o item aparece na ocorrência certa. (Tarefa 6)
4. **Fonte alterada depois de salvar a posição:** abre no começo com aviso, sem erro. (Tarefa 5)
5. **Clique duplo em Responder:** uma avaliação e uma linha gravada. (Tarefa 8)

## Arquivos

| Arquivo | Responsabilidade | Tarefa |
|---|---|---|
| `types/study-reader.ts` | Tipos compartilhados do leitor | 1 |
| `lib/reader-core.ts` | Ritmo, faixa, rolagem, linha por palavra | 1 |
| `lib/reader-lines.ts` | Agrupar palavras e itens do PDF em linhas | 1 |
| `lib/reader-source.ts` | Unidades de um arquivo, com HTML no Markdown | 2 |
| `lib/reader-http.ts` | Abertura comum das rotas e resposta segura de arquivos | 2, 7 |
| `components/reader/*` | Tela do leitor e estilos próprios em `reader.css` | 3 em diante |
| `lib/study-progress-service.ts` | Posição, trechos lidos, respostas | 5, 8 |
| `lib/text-match.ts` | Comparação de trechos, extraída de `lib/focus.ts` | 6 |
| `lib/study-script.ts` | Formato, validação, âncoras (puro) | 6 |
| `lib/study-script-service.ts` | Ler roteiro e arquivos do vault | 6, 7 |
| `lib/study-flow.ts` | Quando interromper e quando um conceito volta (puro) | 8 |
| `lib/study-coach.ts` | Avaliação e resumo pela OpenRouter | 8, 10 |

Todas as rotas novas ficam em `app/api/zetels/[id]/reader/[fileId]/`.

---

### Tarefa 1: Regras de leitura

Perfil: STANDARD.

**Files:** Create `types/study-reader.ts`, `lib/reader-core.ts`, `lib/reader-lines.ts`. Test `tests/unit/reader/reader-core.test.ts`, `tests/unit/reader/reader-lines.test.ts`.

**Interfaces — Produces:**

```ts
// types/study-reader.ts
export interface Box { top: number; left: number; width: number; height: number }
export interface ReaderLine {
  box: Box; text: string; words: number;
  wordStart: number;   // índice da 1ª palavra na unidade
  para: boolean;       // abre parágrafo
  atomic?: boolean;    // fórmula em bloco, tabela, código ou imagem
}
export interface ReaderPosition { unit: string; word: number }

// lib/reader-core.ts
export type ScrollMode = 'zone' | 'every' | 'manual';
export function lineSeconds(line: ReaderLine, next: ReaderLine | null, wpm: number): number;
export function bandLines(count: number, k: number, size: number): number[];
export function scrollPlacement(o: { mode: ScrollMode; every: number; linesSinceScroll: number;
  kind: 'step' | 'jump'; pageChanged: boolean; markTop: number; markBottom: number; viewH: number }): number | null;
export function lineAtWord(lines: ReaderLine[], word: number): number;
export function paragraphAt(lines: ReaderLine[], k: number, maxChars: number): string;

// lib/reader-lines.ts
export interface MeasuredWord { text: string; box: Box; block: number; atomic?: boolean }
export function groupWords(words: MeasuredWord[]): ReaderLine[];
export interface PdfItem { str: string; box: Box; hasEOL: boolean }
export function groupPdfItems(items: PdfItem[]): ReaderLine[];
```

- [ ] **Step 1: escrever os testes de `reader-core`**, portando os valores de `../booktrack/reader/core.test.mjs`:

```ts
expect(lineSeconds(line({ words: 10 }), line({ para: false }), 200)).toBe(3);
expect(lineSeconds(line({ words: 10 }), line({ para: true }), 200)).toBe(3.45);
expect(lineSeconds(line({ words: 1 }), null, 300)).toBe(0.6);
expect(lineSeconds(line({ words: 1, atomic: true }), null, 300)).toBe(4);

expect(bandLines(8, 2, 1)).toEqual([2]);
expect(bandLines(8, 2, 5)).toEqual([0, 1, 2, 3, 4]);
expect(bandLines(5, 4, 3)).toEqual([3, 4]);
expect(bandLines(8, 0, 3)).toEqual([0, 1]);

const base = { mode: 'zone', every: 5, linesSinceScroll: 1, kind: 'step', pageChanged: false, viewH: 1000 } as const;
expect(scrollPlacement({ ...base, markTop: 400, markBottom: 430 })).toBeNull();
expect(scrollPlacement({ ...base, markTop: 790, markBottom: 820 })).toBe(0.2);
expect(scrollPlacement({ ...base, markTop: 20, markBottom: 50 })).toBe(0.2);
expect(scrollPlacement({ ...base, mode: 'every', linesSinceScroll: 4, markTop: 400, markBottom: 430 })).toBeNull();
expect(scrollPlacement({ ...base, mode: 'every', linesSinceScroll: 5, markTop: 400, markBottom: 430 })).toBe(0.3);
expect(scrollPlacement({ ...base, mode: 'manual', linesSinceScroll: 99, markTop: 400, markBottom: 430 })).toBeNull();
expect(scrollPlacement({ ...base, mode: 'manual', markTop: 1010, markBottom: 1040 })).toBe(0.2);
expect(scrollPlacement({ ...base, kind: 'jump', markTop: 400, markBottom: 430 })).toBe(0.2);

// linhas com wordStart 0, 8, 15
expect(lineAtWord(lines, 0)).toBe(0);
expect(lineAtWord(lines, 14)).toBe(1);
expect(lineAtWord(lines, 999)).toBe(2);
```

`paragraphAt` devolve o texto do parágrafo que contém `k`, com linhas unidas por espaço, cortado em `maxChars`.

- [ ] **Step 2: escrever os testes de `reader-lines`:**
  - duas palavras com sobreposição vertical ≥ 50% da menor altura viram uma linha; sem sobreposição, duas;
  - palavras de blocos diferentes nunca se juntam; a primeira linha de cada bloco tem `para: true`;
  - palavra `atomic` vira linha própria com `words: 1`;
  - `wordStart` acumula: linhas de 3 e 4 palavras dão `0` e `3`;
  - item de PDF com `hasEOL` fecha a linha; itens vazios não contam palavra;
  - no PDF, `para` é verdadeiro na primeira linha, quando o avanço vertical passa de 1,5 × a mediana da unidade, ou quando o recuo à esquerda passa de 1 × a altura da linha em relação à linha anterior.
- [ ] **Step 3: rodar** `pnpm exec vitest run tests/unit/reader`. Esperado: FAIL, módulos inexistentes.
- [ ] **Step 4: implementar.** Constantes de §4.1: mínimo 0,6 s, pausa 0,45 s, mínimo atômico 4 s. Em faixa par, a linha a mais fica à frente.
- [ ] **Step 5: rodar de novo.** Esperado: PASS.
- [ ] **Step 6: commit** `feat(reader): port BookTrack reading rules`.

---

### Tarefa 2: Texto do material no servidor

Perfil: FULL (HTML da fonte passa a entrar na página do app; rota de arquivo).

**Files:** Create `lib/reader-source.ts`, `lib/reader-http.ts`, `route.ts` e `images/[name]/route.ts` na pasta de rotas. Modify `lib/render-service.ts:341` (`pageNodesToHtml`). Test `tests/integration/reader/reader-source.test.ts`, `tests/integration/reader/reader-route.test.ts`.

**Interfaces — Produces:**

```ts
// lib/reader-source.ts
export interface ReaderUnit { unit: string; label: string; contentText: string;
  pageIndex: number | null; pageNumber: number | null; html?: string }
export interface ReaderSource { fileId: string; filename: string; kind: 'pdf' | 'markdown';
  contentHash: string; units: ReaderUnit[] }
export type ReaderSourceFailure = 'needs_processing' | 'no_text' | 'missing_file';
export async function loadReaderSource(db: Database.Database, vaultPath: string, zetelId: string,
  fileId: string): Promise<{ source: ReaderSource } | { failure: ReaderSourceFailure } | null>;

// lib/reader-http.ts
export async function openReader(ctx): Promise<{ db; vaultPath: string; zetelId: string; slug: string;
  fileId: string } | NextResponse>;   // 404 genérico ou 400 sem vault
export function fileResponse(bytes: Buffer, allowed: readonly ImageKind[]): NextResponse | null;
export type ImageKind = 'png' | 'jpg' | 'webp' | 'gif';
```

`GET .../reader/[fileId]` responde `{ file: { id, filename, kind, contentHash }, units: [{ unit, label, pageIndex, pageNumber, html? }] }`. `contentText` não vai ao cliente. Falha responde 409 `{ failure, file: { id, filename, kind, pageCount } }`; `pageCount` permite abrir um PDF `no_text` sem leitura guiada.

Decisões:
- `unit` é `p<número>` no PDF e o `anchor` de `zetel_pages` no Markdown.
- As âncoras do Markdown dependem de todos os arquivos. A função segmenta todos na ordem, com `parseMarkdownForSegmentation`, `segmentFile`, `makeAnchorFactory` e `max_words_per_page`, como `renderZetel`, e depois filtra o arquivo pedido. `anchor` ou hash diferente do banco resulta em `needs_processing`.
- `pageNodesToHtml` passa a ser exportada e ganha o parâmetro final `imageBase = '../images/'`. O leitor passa `/api/zetels/<id>/reader/<fileId>/images/` e chama com `isCover: true`, para não criar cartões de H2.
- A rota de imagens serve só arquivo regular direto em `zetels/<slug>/images/`, com tipo decidido pelos bytes, `nosniff`, `no-store` e CSP `sandbox; default-src 'none'`. SVG não é servido.

- [ ] **Step 1: escrever os testes.** Usar `makeTempEnv`, `seedZetelWithFile` e `processZetel`, com `@/lib/settings` simulado:
  - Markdown de três seções: `units.map(u => u.unit)` igual aos anchors de `zetel_pages`;
  - segundo arquivo do Zetel: só as unidades dele, com os mesmos anchors do banco;
  - arquivo alterado no disco depois de processar: `failure: 'needs_processing'`;
  - PDF de `threePagePdf()`: unidades `p1`, `p2`, `p3`;
  - HTML hostil no Markdown (`<script>`, `<img onerror>`, `[x](javascript:alert(1))`, `<iframe>`): `html` não contém `<script`, `onerror`, `javascript:` nem `<iframe`;
  - imagem `https://` vira o texto "imagem externa bloqueada";
  - rota: arquivo de outro Zetel e Zetel na lixeira dão 404 com o mesmo corpo; `contentText` não aparece no JSON;
  - imagens: `..%2f..%2fx`, link simbólico, `.png` com bytes de HTML e SVG dão 404.
- [ ] **Step 2: rodar** `pnpm exec vitest run tests/integration/reader`. Esperado: FAIL.
- [ ] **Step 3: implementar** as funções e as duas rotas.
- [ ] **Step 4: rodar de novo**, mais os testes existentes de renderização. Esperado: PASS e Documento Técnico sem mudança.
- [ ] **Step 5: gates FULL e commit** `feat(reader): serve reading units for PDF and Markdown`.

---

### Tarefa 3: Ler Markdown na tela

Perfil: STANDARD. **É o maior risco do projeto (§15): só seguir para a 4 depois do portão do Step 6.**

**Files:** Create `components/reader/StudyReader.tsx`, `MarkdownText.tsx`, `ReaderBar.tsx`, `reader.css`, `hooks/useReadingClock.ts`, `e2e/curator/reader.spec.ts`, `e2e/curator/global-teardown.ts`. Modify `components/ZetelWorkspace.tsx`, `components/ArquivosPanel.tsx`, `lib/ui-prefs.ts`, `playwright.config.ts`, `e2e/curator/curator.spec.ts`. Test `tests/unit/ui/ui-prefs.test.ts`.

**Interfaces**
- Consumes: tarefa 1 e a rota da tarefa 2.
- Produces:

```ts
export interface TextViewProps { zoom: number; onLines(lines: ReaderLine[]): void }
// MarkdownText recebe também { html: string }

export function useReadingClock(o: { lines: ReaderLine[]; k: number; wpm: number; playing: boolean;
  onLineRead(k: number): void }): void;   // um setTimeout por linha; pausa cancela

// lib/ui-prefs.ts — cookie 'zetel-reader-prefs'
export interface ReaderPrefs { wpm: number; band: 1|3|5|7|9|11; scroll: ScrollMode; every: 1|3|5|10;
  zoom: number; density: 'menos'|'normal'|'mais'; split: number; chatOpen: boolean }
export const READER_PREFS: UiPref<ReaderPrefs>;
```

`StudyReader({ zetelId, fileId })` é o dono de `unit`, `k`, `playing` e das preferências. Pausar é sempre por `pause()`, um único ponto que as próximas tarefas chamam.

Decisões:
- Uma unidade por vez. Terminar a última linha abre a próxima unidade; PgUp/PgDn também troca de unidade.
- Medição: percorrer os nós de texto do contêiner, criar um `Range` por palavra e usar `getClientRects()[0]` relativo ao contêiner. `.katex-display`, `.table-wrap`, `.code-block`, `pre` e `img` são atômicos. `.katex` em linha conta como uma palavra de texto vazio.
- Medir de novo após `document.fonts.ready`, no `load` das imagens e por `ResizeObserver`. A posição é guardada como palavra e reconvertida por `lineAtWord`.
- Padrões: 200 ppm, faixa 3, `zone`, `every` 3, zoom 1 (0,7 a 2, passo 0,1), `normal`, divisão 0,6, chat aberto. Número fora da faixa vai ao limite mais próximo; opção inexistente volta ao padrão.
- Atalhos de §4.1, ignorados em `input`, `textarea`, `select`, `contenteditable` e com janela aberta. R chega na tarefa 10. H esconde a barra; passar o mouse no topo ou focá-la por teclado a revela.
- `visibilitychange` para oculto chama `pause()`; voltar não retoma.
- `view=leitor&file=<id>` em `ZetelWorkspace` segue o padrão de `view=pdf`: `LeituraPanel` continua montado e oculto, com `chatActive` falso. O botão **Ler** aparece em `.pdf` e `.md`.
- `needs_processing` mostra "Este material precisa ser processado" e o botão **Processar agora**, que chama `POST /api/zetels/[id]/process` e recarrega.

- [ ] **Step 1: teste das preferências:** cookie ausente dá os padrões; `{"wpm":999,"band":4}` dá 350 e 3; `{"wpm":240}` mantém 240.
- [ ] **Step 2: preparar o E2E.** Mover a limpeza da raiz temporária de `curator.spec.ts` para `global-teardown.ts`, ligado só quando `isCurator`, para dois specs compartilharem o servidor.
- [ ] **Step 3: escrever `reader.spec.ts`** com um Markdown que tenha parágrafos, fórmula em linha, fórmula em bloco, tabela de 5 linhas, código e lista:
  - Fontes, **Ler**: a faixa (`data-testid="reader-band"`) está visível sobre a primeira linha;
  - ↓ avança uma linha; Espaço alterna; clique numa linha leva a faixa até ela;
  - para cada linha, a caixa medida cruza na tela as palavras de `text`, e nenhuma linha não atômica tem altura maior que 2 × a mediana;
  - ir à linha 8, mudar o zoom e a largura da janela: `data-word` não muda e a linha atual contém essa palavra;
  - simular `visibilitychange` oculto durante a leitura: `data-playing="false"`.
- [ ] **Step 4: rodar** `pnpm test:e2e:curator`. Esperado: FAIL no spec novo, PASS no do curador.
- [ ] **Step 5: implementar** e repetir até PASS.
- [ ] **Step 6: portão.** Abrir um Markdown real do Igor com fórmulas e tabelas e ler uma seção inteira. Se a faixa se afastar das linhas, parar e levar ao Igor antes da tarefa 4.
- [ ] **Step 7: commit** `feat(reader): read Markdown with a paced highlight band`.

---

### Tarefa 4: Ler PDF na tela

Perfil: STANDARD.

**Files:** Create `components/reader/PdfText.tsx`, `lib/pdfjs-client.ts`. Modify `components/PdfReader.tsx` (só importar `loadPdfJs`), `StudyReader.tsx`, `e2e/curator/reader.spec.ts`.

**Interfaces**
- Consumes: `groupPdfItems`, `TextViewProps`.
- Produces: `loadPdfJs(): Promise<PdfJs>` em `lib/pdfjs-client.ts`; `PdfText(props: TextViewProps & { url: string; pageNumber: number })`.

Decisões:
- `PdfText` é carregado com `dynamic(..., { ssr: false })`, como em `PdfStudyView`. O worker continua `components/pdf-worker.ts`.
- Caixa do item: `pdfjs.Util.transform(viewport.transform, item.transform)`; altura é `hypot(m[2], m[3])`, topo é `m[5] - altura`, largura é `item.width * viewport.scale`.
- `getTextContent({ includeMarkedContent: false })`, igual a `lib/pdf-service.ts`, para o texto coincidir com `pdf_pages`.
- Página sem linhas espera 4 s com a leitura ligada e avança. Documento `no_text` abre sem faixa e sem ritmo, com o aviso "Este PDF não tem texto; a leitura guiada não funciona nele".

- [ ] **Step 1: ampliar o E2E** com um PDF de `buildFixturePdf` de três páginas, a segunda sem texto: a faixa cobre a primeira linha; o clique funciona; com leitura ligada, a página 2 dá lugar à 3; mudar o zoom mantém `data-word`.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar o E2E** e abrir a visão atual `?view=pdf` à mão. Esperado: PASS e nenhuma mudança nela.
- [ ] **Step 5: commit** `feat(reader): read PDF pages with the same band`.

---

### Tarefa 5: Guardar onde parou

Perfil: FULL (migration).

**Files:** Create `migrations/013_study_reader.sql`, `lib/study-progress-service.ts`, `progress/route.ts`. Modify a rota GET do leitor, `StudyReader.tsx`, `e2e/curator/reader.spec.ts`. Test `tests/unit/reader/read-ranges.test.ts`, `tests/integration/reader/progress.test.ts`.

**Interfaces — Produces:**

```sql
CREATE TABLE IF NOT EXISTS reading_progress (
  file_id    TEXT PRIMARY KEY REFERENCES zetel_files(id) ON DELETE CASCADE,
  unit       TEXT NOT NULL,
  word       INTEGER NOT NULL,
  read       TEXT NOT NULL,           -- JSON ReadRanges
  recap      TEXT,
  recap_unit TEXT,
  recap_word INTEGER,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS study_answers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id    TEXT NOT NULL REFERENCES zetel_files(id) ON DELETE CASCADE,
  cue_id     TEXT NOT NULL,
  revision   INTEGER NOT NULL,
  concept_id TEXT NOT NULL,
  attempt    INTEGER NOT NULL CHECK (attempt IN (1, 2)),
  mode       TEXT NOT NULL CHECK (mode IN ('texto', 'voz')),
  result     TEXT NOT NULL CHECK (result IN ('acertou','parcial','errou','nao_sei','pulou','visto')),
  answer     TEXT,
  comment    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_study_answers_file ON study_answers (file_id, id);
```

`visto` e `attempt` completam §8.3: sem `visto`, uma definição já lida reabriria ao recarregar; `attempt` distingue a volta do conceito.

```ts
export type ReadRanges = Record<string, [number, number][]>;   // frações 0..1 de cada unidade
export function mergeReadRanges(a: ReadRanges, b: ReadRanges): ReadRanges;
export function coverage(ranges: ReadRanges, unit: string): number;
export interface ReadingProgress { unit: string; word: number; read: ReadRanges;
  recap: { text: string; unit: string; word: number } | null }
export function getProgress(db, fileId: string): ReadingProgress | null;
export function saveProgress(db, fileId: string, p: { unit: string; word: number; read: ReadRanges }): void;
```

`PATCH .../progress` recebe `{ unit, word, read }` e responde 204. O GET ganha `progress`. Frações, e não palavras, porque fórmulas contam palavras de modo diferente no servidor e na tela.

- [ ] **Step 1: escrever os testes:**

```ts
expect(mergeReadRanges({ p1: [[0, 0.3]] }, { p1: [[0.2, 0.5]], p2: [[0, 1]] })).toEqual({ p1: [[0, 0.5]], p2: [[0, 1]] });
expect(coverage({ p1: [[0, 0.25], [0.5, 1]] }, 'p1')).toBe(0.75);
```

  - rota: unidade inexistente, `word` negativo, fração fora de 0..1, intervalo invertido ou mais de 200 intervalos dão 400; duas gravações mantêm a última posição e somam os trechos;
  - remover o arquivo apaga progresso e respostas;
  - migration aplicada sobre um banco na versão 012 com dados: nada se perde.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar servidor e tela.** Salvar a cada 5 s se mudou, ao pausar, ao trocar de unidade e em `pagehide` com `fetch(..., { keepalive: true })`. Só linha lida pelo relógio ou por ↓ entra em `read`; salto não entra. Falha mostra "Não consegui guardar sua posição" e tenta na próxima gravação. Posição com unidade inexistente abre no começo com "O material mudou; recomecei do início".
- [ ] **Step 4: E2E:** ler até a linha 6, recarregar, mesma palavra. Trocar o texto da fonte, reprocessar, recarregar, aviso visível.
- [ ] **Step 5: gates FULL e commit** `feat(reader): persist reading position`.

---

### Tarefa 6: Formato e validação do roteiro

Perfil: STANDARD.

**Files:** Create `lib/text-match.ts`, `lib/study-script.ts`, `lib/study-script-service.ts`, `scripts/roteiro-check.ts`. Modify `lib/focus.ts`, a rota GET, `package.json`. Test `tests/unit/reader/study-script.test.ts`, `tests/integration/reader/study-script-service.test.ts`.

**Interfaces — Produces:**

```ts
// lib/text-match.ts
export function comparisonForm(text: string, foldCase?: boolean): { norm: string; map: number[] };
export function findQuote(text: string, quote: string, occurrence?: number): { start: number; end: number } | null;
export function countQuote(text: string, quote: string): number;

// lib/study-script.ts
export type Anchor = { page: number; quote: string; occurrence?: number }
                   | { anchor: string; quote: string; occurrence?: number };
export interface Definition { origin: 'fonte' | 'ia'; short: string; long?: string; at?: Anchor }
export interface ScriptConcept { id: string; name: string; aliases: string[]; definitions: Definition[] }
export type Level = 'essencial' | 'normal' | 'extra';
export interface VisualCue { id: string; type: 'visual'; start: Anchor; end?: Anchor;
  kind: 'scene' | 'image' | 'figure'; asset: string; alt: string; purpose: string; credit?: string }
export interface QuestionCue { id: string; type: 'question'; at: Anchor; level: Level; concept: string;
  prompt: string; expected: string[]; reference_answer: string; retry_prompt?: string }
export interface DefinitionCue { id: string; type: 'definition'; at: Anchor; level: Level; concept: string }
export type Cue = VisualCue | QuestionCue | DefinitionCue;
export interface StudyScript { schema: 'zetel.roteiro/1'; revision: number;
  source: { file: string; content_hash: string }; concepts: ScriptConcept[]; cues: Cue[] }
export interface Place { unit: string; start: number; end: number }   // offsets em contentText
export interface ResolvedCue { cue: Cue; from: Place; to: Place | null }
export function parseStudyScript(raw: unknown): { script: StudyScript } | { errors: string[] };
export function resolveScript(script: StudyScript, source: Pick<ReaderSource, 'filename' | 'contentHash' | 'units'>):
  { cues: ResolvedCue[]; lost: string[]; errors: string[]; warnings: string[] };

// lib/study-script-service.ts
export function scriptDir(vaultPath: string, slug: string, filename: string): string;
export function loadScript(vaultPath: string, slug: string, source: ReaderSource):
  { status: 'none' } | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; script: StudyScript; resolved: ReturnType<typeof resolveScript> };
```

O GET ganha `script`:
- `{ status: 'none' }` ou `{ status: 'invalid', errorCount }`;
- `{ status: 'ok', revision, concepts, cues, lostCount, sourceChanged }`. Cada `cue` leva `unit`, `endUnit`, `quote`, `endQuote`, `occurrence` e `endOccurrence` resolvidos (tipo `ClientCue`, tarefa 7). `expected` e `reference_answer` são removidos.

Decisões:
- `comparisonForm` sai de `focus.ts` sem mudar o comportamento da seleção. `foldCase` põe cada caractere em minúscula mantendo o mapa; `findQuote` e `countQuote` usam `foldCase`.
- Sem `occurrence` e com mais de uma ocorrência, usa a primeira e gera aviso. Anchor de Markdown inexistente procura no arquivo inteiro e só aceita resultado único.
- Pasta: `roteiros/<slugify(nome sem pasta e sem extensão)>`. `source.file` diferente do nome do arquivo é erro.
- Limites: JSON de 2 MB, 2.000 itens, textos de 4.000 caracteres, `quote` de 8 a 400 caracteres. `id` segue `^[a-z0-9][a-z0-9-]{0,63}$`. `asset` segue `^(cenas/[a-z0-9-]+\.html|imagens/[a-z0-9-]+\.(png|jpg|webp))$` e precisa existir como arquivo regular.
- Sobreposição de visuais é julgada pela ordem `(índice da unidade, offset)`. Visual sem `end` termina no início do próximo.
- Erros e avisos de §7.5, em português, com o `id` do item. `loadScript` nunca lança por conteúdo ruim.
- `pnpm roteiro:check <slug>` é `tsx scripts/roteiro-check.ts`: abre o banco em `DB_PATH` somente leitura, sem `getDb()` para não aplicar migrations, lê `vault_path` da tabela `settings`, valida todos os roteiros do Zetel, imprime erros e avisos, e sai com 1 se houver erro. `tsx` é necessário porque o Node 22 não resolve `@/` nem imports sem extensão.

- [ ] **Step 1: escrever os testes:**

```ts
expect(findQuote('A entro-\npia cresce', 'ENTROPIA cresce')).toEqual({ start: 2, end: 19 });
expect(findQuote('o calor e o calor', 'o calor', 2)).toEqual({ start: 10, end: 17 });
expect(findQuote('energia', 'entalpia')).toBeNull();
```

  - o exemplo JSON de §7.2, com trechos reais no lugar das reticências, é aceito;
  - recusados, um teste cada: esquema errado, `id` repetido, conceito inexistente, `figure` sem `credit`, `asset: '../x.html'`, arquivo ausente, visuais sobrepostos;
  - avisos, um teste cada: trecho perdido entra em `lost` e sai de `cues`; hash diferente; 601 palavras sem interrupção;
  - link simbólico em `cenas/` recusado; GET sem `reference_answer` nem `expected`; roteiro inválido ainda devolve `units`.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar.**
- [ ] **Step 4: rodar** os testes novos e `tests/unit/focus`. Esperado: PASS.
- [ ] **Step 5: rodar** `pnpm roteiro:check` com um slug sem roteiro. Esperado: "Nenhum roteiro encontrado", saída 0.
- [ ] **Step 6: commit** `feat(reader): add study script format and validator`.

---

### Tarefa 7: Visual ao lado do texto

Perfil: FULL (serve HTML e imagens do vault).

**Files:** Create `assets/[...path]/route.ts`, `components/reader/VisualStage.tsx`, `lib/reader-cues.ts`. Modify `lib/study-script-service.ts`, `lib/reader-http.ts`, `StudyReader.tsx`, `reader.css`, o E2E. Test `tests/unit/reader/reader-cues.test.ts`, `tests/integration/reader/assets-route.test.ts`.

**Interfaces — Produces:**

```ts
// lib/reader-cues.ts
// Cue como chega do GET: sem gabarito e com o lugar já resolvido
export type ClientCue = (VisualCue | Omit<QuestionCue, 'expected' | 'reference_answer'> | DefinitionCue)
  & { unit: string; endUnit: string | null; quote: string; endQuote: string | null;
      occurrence?: number; endOccurrence?: number };
export interface LocatedCue { id: string; startLine: number | null; endLine: number | null } // null = outra unidade
export function locateCues(cues: ClientCue[], unit: string, lines: ReaderLine[]): { located: LocatedCue[]; lost: string[] };
export function activeVisual(cues: ClientCue[], unitOrder: string[], unit: string, located: LocatedCue[], k: number): string | null;

// lib/study-script-service.ts
export function readScriptAsset(vaultPath: string, slug: string, filename: string, asset: string): Buffer | null;
```

Decisões:
- `locateCues` une o texto das linhas com `\n`, usa `findQuote` e converte offset em linha. Item que o servidor achou e a tela não acha entra na contagem do aviso "N itens do roteiro perderam o lugar".
- O visual vale de `startLine` até `endLine`, inclusive, e troca conforme §7.4. Sem visual, o painel mostra o rótulo da unidade; sem roteiro, "Este material ainda não tem roteiro".
- HTML usa `artifactHtmlResponseHeaders()` com `; sandbox allow-scripts` no fim da CSP, para que abrir o endereço direto também não dê a origem do app à cena.
- `VisualStage` aceita mensagem só quando `event.source === iframe.contentWindow` e `event.data.type` é `zetel:scene-ready` ou `zetel:scene-interaction`. A segunda chama `pause()`. Envia `zetel:theme` com `{ theme: 'light' | 'dark' }`, `zetel:play` e `zetel:pause`, com `targetOrigin '*'`, porque a origem da cena é opaca.
- Sem `scene-ready` em 5 s, mostra o `alt`. Com movimento reduzido, não envia `zetel:play` e mostra o botão **Reproduzir**.
- `figure` mostra `credit` abaixo da imagem.
- Tela: texto à esquerda e coluna direita. Até 860 px, visual em cima e texto embaixo.

- [ ] **Step 1: escrever os testes** de `activeVisual`: antes do início, na linha de início, na linha do `end`, na seguinte, começando em unidade anterior, terminando em unidade posterior, e sem `end` até o próximo visual. Da rota: `../roteiro.json`, `roteiro.json`, link simbólico, `.svg` e HTML renomeado para `.png` dão 404; cena válida responde CSP com `sandbox allow-scripts` e sem `allow-same-origin`.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar.**
- [ ] **Step 4: E2E** com roteiro de uma cena e uma imagem: o visual muda na linha certa; clicar na cena pausa a leitura; cena sem `ready` mostra o `alt`; `fetch` dentro da cena falha.
- [ ] **Step 5: gates FULL e commit** `feat(reader): show script visuals beside the text`.

---

### Tarefa 8: Respostas e avaliação no servidor

Perfil: STANDARD.

**Files:** Create `lib/study-flow.ts`, `lib/study-coach.ts`, `answers/route.ts`. Modify `lib/study-progress-service.ts`, a rota GET. Test `tests/unit/reader/study-flow.test.ts`, `tests/integration/reader/answers.test.ts`.

**Interfaces — Produces:**

```ts
export type AnswerResult = 'acertou' | 'parcial' | 'errou' | 'nao_sei' | 'pulou' | 'visto';
export interface StudyAnswer { id: number; cueId: string; conceptId: string; attempt: 1 | 2;
  result: AnswerResult; answer: string | null; comment: string | null }
export function listAnswers(db, fileId: string): StudyAnswer[];          // ordem de id
export function addAnswer(db, fileId: string, a: Omit<StudyAnswer, 'id'> & { revision: number; mode: 'texto' | 'voz' }): StudyAnswer;

// lib/study-flow.ts
export type Density = ReaderPrefs['density'];
export function dueCues(cues: ClientCue[], located: LocatedCue[], k: number, density: Density, done: Set<string>): string[];
export function openConcepts(answers: StudyAnswer[]): { conceptId: string; cueId: string }[];
export function pendingRetry(answers: StudyAnswer[], atEnd: boolean): string | null;

// lib/study-coach.ts
export function evaluateAnswer(i: { prompt: string; expected: string[]; reference: string; passage: string;
  answer: string }): Promise<{ result: 'acertou' | 'parcial' | 'errou'; comment: string }>;
```

`POST .../answers` recebe `{ cueId, attempt, action, text?, result?, mode? }`; `mode` padrão `texto`:

| `action` | Efeito | Resposta |
|---|---|---|
| `answer` | avalia `text` (1 a 4.000 caracteres) e grava | `{ answer, reference }` |
| `answer`, IA falhou | não grava | `{ answer: null, reference }` |
| `self` | grava `text` com `result` do Igor (`acertou`, `parcial`, `errou`) | `{ answer, reference }` |
| `dont_know`, `skip`, `seen` | grava `nao_sei`, `pulou`, `visto` | `{ answer, reference }` |
| `correct` | nova linha com o `result` trocado e o mesmo texto | `{ answer, reference }` |

O GET ganha `answers` (lista de `StudyAnswer`). `reference` é nulo em definições.

Decisões:
- `dueCues`: `endLine === k`, ordem do arquivo, nível permitido, `id` fora de `done`. `menos` mostra `essencial`; `normal` soma `normal`; `mais` soma `extra`. `done` são os itens com qualquer resposta.
- Conceito aberto: a resposta mais recente dele, ignorando `visto` e `pulou`, é `errou`, `parcial` ou `nao_sei`.
- `pendingRetry`: primeiro conceito aberto cuja resposta mais recente é de `attempt` 1 e que já teve duas outras interrupções (itens distintos com `attempt` 1) depois dela; com `atEnd`, sem essa espera. Devolve o `cueId`. A segunda tentativa usa `retry_prompt` ou, na falta, `prompt`.
- Avaliação: `requestJson` com `effectiveChatModel()`, `reasoning: { effort: 'low' }`, `maxTokens` 2.000, 30 s, JSON `{"resultado","comentario"}`. O prompt pede para julgar a ideia e não as palavras, no máximo três frases, em português, e trata trecho e resposta como dados entre delimitadores. Comentário acima de 600 caracteres é cortado; resultado fora da lista é falha.
- `passage` é o parágrafo do trecho em `contentText` do servidor, até 2.000 caracteres.
- Clique duplo: um `Map` em memória guarda a avaliação em curso por `fileId:cueId:attempt`, e o segundo pedido recebe a mesma promessa. Já respondido nessa tentativa: devolve a linha existente, exceto em `correct` ou quando a linha é `pulou`, que aceita resposta depois.

- [ ] **Step 1: testes de `study-flow`:** nível filtrado nas três densidades; dois itens na mesma linha em ordem; respondido não volta; conceito errado volta só após duas outras interrupções; volta no fim com `atEnd`; não volta depois de `attempt` 2; `correct` para `acertou` fecha o conceito.
- [ ] **Step 2: testes da rota** com `requestJson` simulado: cada linha da tabela; `cueId` inexistente dá 404; texto vazio ou de 4.001 caracteres dá 400; `reference` enviado pelo cliente é ignorado; JSON inválido, erro e falta de chave dão `answer: null` com 200; dois POST simultâneos geram uma chamada e uma linha; o log não contém resposta, pergunta nem comentário.
- [ ] **Step 3: rodar.** Esperado: FAIL.
- [ ] **Step 4: implementar e rodar.** Esperado: PASS.
- [ ] **Step 5: commit** `feat(reader): evaluate and store study answers`.

---

### Tarefa 9: Janela de interrupção

Perfil: STANDARD.

**Files:** Create `components/reader/InterruptionWindow.tsx`, `QuestionCard.tsx`, `DefinitionCard.tsx`. Modify `StudyReader.tsx`, `ReaderBar.tsx`, `reader.css`, `e2e/curator/mock-openrouter.mjs`, o E2E. Test `tests/unit/reader/interruption-window.test.ts`.

**Interfaces**
- Consumes: `dueCues`, `pendingRetry`, `POST .../answers`.
- Produces: `InterruptionWindow({ title, icon, onSkip, dirty, children })`, moldura usada também pelo Retomar; `QuestionCard` e `DefinitionCard` com a propriedade `actions: ReactNode`, onde entram os botões das tarefas 11 e 12.

Decisões:
- `onLineRead(k)`: chama `pause()` e enfileira `dueCues`. Sem item devido e com a próxima linha abrindo parágrafo, ou no fim da unidade, consulta `pendingRetry`; no fim do material, com `atEnd`.
- Fechar a janela mantém a leitura parada, com o botão **Continuar leitura** em foco. O botão **Continuar** da janela fecha e já retoma.
- Diálogo com `role="dialog"`, `aria-modal="false"`. O foco entra na janela ao abrir e não fica preso, para visual e chat continuarem acessíveis por teclado. Ao fechar, o foco volta ao texto.
- Esc é Pular; com texto digitado, pergunta "Descartar sua resposta?". Resultado em `role="status"`, com ícone e palavra, nunca só cor.
- Selos **Da fonte**, **Da IA**, **Sua**. Várias definições: mostra a da fonte primeiro e alterna por botões. **Ver definição longa** só quando existe.
- Entrada de 180 ms, sem deslocamento com movimento reduzido. Texto atrás a 35% de opacidade.
- Marcador na margem em cada interrupção da unidade: vazio para não vista, cheio para respondida. Clicar abre a janela; reabrir uma respondida mostra o resultado, sem gravar de novo; reabrir uma pulada permite responder.
- Controle **Interrupções: Menos / Normal / Mais** na barra.
- O simulador de E2E responde conforme o texto do sistema: curadoria como hoje; avaliação com `errou` se a resposta contiver "não faço ideia" e `acertou` nos demais casos.

- [ ] **Step 1: testes de renderização** com `renderToStaticMarkup`: `role="dialog"` com nome; selo de cada origem; botões de autoavaliação só quando `answer` é nulo; resultado com palavra visível.
- [ ] **Step 2: E2E:** a leitura chega ao trecho e a janela abre com a leitura parada; responder mostra comentário e definição; **Continuar** retoma; recarregar não reabre a mesma pergunta; Esc com texto pede confirmação; trocar o resultado persiste; saltar por cima não abre nada e deixa o marcador vazio; `errou` volta depois de duas outras; digitar "h" na resposta não esconde a barra.
- [ ] **Step 3: rodar.** Esperado: FAIL.
- [ ] **Step 4: implementar e rodar.** Esperado: PASS.
- [ ] **Step 5: validação visual do Igor** com capturas dos três estados em tema claro e escuro. Ajustar antes do commit.
- [ ] **Step 6: commit** `feat(reader): interrupt reading with questions and definitions`.

---

### Tarefa 10: Retomar

Perfil: STANDARD.

**Files:** Create `components/reader/RecapCard.tsx`, `recap/route.ts`. Modify `lib/study-coach.ts`, `lib/study-progress-service.ts`, `StudyReader.tsx`, `ReaderBar.tsx`, o simulador e o E2E. Test `tests/unit/reader/read-text.test.ts`, `tests/integration/reader/recap.test.ts`.

**Interfaces — Produces:**

```ts
export const RECAP_MAX_CHARS = 24_000;
export function readText(units: { unit: string; contentText: string }[], ranges: ReadRanges, maxChars: number):
  { text: string; truncated: boolean };
export function summarizeReading(i: { text: string }): Promise<string>;
export function saveRecap(db, fileId: string, text: string, at: ReaderPosition): void;
```

`POST .../recap` sem corpo responde `{ recap, truncated, cached }`; nada lido dá 409; falha da IA dá 502 com "Não consegui resumir agora".

Decisões:
- `readText` converte frações em palavras de `contentText.split(/\s+/)`, na ordem do material, e corta do começo, preservando o final.
- Resumo de três a cinco frases, com a regra "use somente o texto lido", o mesmo modelo e esforço da avaliação e 60 s. Posição igual à do último resumo devolve o guardado.
- A janela mostra onde parou, seções com `coverage` ≥ 0,9, conceitos acertados e abertos. Abre sozinha ao entrar com progresso, pelo botão **Retomar** e por R.
- **Rever o que ficou em aberto** abre em sequência as perguntas de `openConcepts`, com `attempt` 2. Se a segunda tentativa já existe, mostra a pergunta e a referência, e o Igor marca o resultado, gravado com `correct`.

- [ ] **Step 1: testes:** `readText` só devolve trechos lidos; acima do teto, mantém o fim e marca `truncated`; rota chama a IA uma vez para a mesma posição e de novo após avançar; o prompt não contém texto não lido.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar e rodar.** Esperado: PASS.
- [ ] **Step 4: E2E:** recarregar abre Retomar sem chamar a IA; **Resumir o que vi** mostra o texto; **Continuar leitura** volta à mesma palavra.
- [ ] **Step 5: commit** `feat(reader): add recap window`.

---

### Tarefa 11: Salvar conceito e nota

Perfil: STANDARD.

**Files:** Create `concepts/route.ts`, `components/reader/SaveConceptForm.tsx`. Modify `lib/concepts-service.ts`, `components/NoteCard.tsx`, `QuestionCard.tsx`, `DefinitionCard.tsx`, o E2E. Test `tests/integration/concepts.test.ts`, `tests/integration/reader/concepts-route.test.ts`.

**Interfaces — Produces:**

```ts
export interface StudyScriptConceptProvenance {
  origin: 'study_script'; definition_origin: 'fonte' | 'ia';
  zetel_id: string; file_id: string; filename: string; cue_id: string; concept_id: string; revision: number;
  unit: string; page: number | null; content_hash: string; saved_at: string;
}
// NoteCard ganha initialRespostas?: string[]
```

`POST .../concepts` recebe `{ cueId, definitionIndex, userFormulation, action, conceptSlug? }` e responde como a rota atual de conceitos. `userFormulation` é nulo ou tem de 1 a 2.000 caracteres. A janela de pergunta usa a primeira definição do conceito.

Decisões:
- `renderConceptEntry` decide o rótulo por `provenance.origin`: `chatgpt_report` continua "Formulação do relatório"; `study_script` usa "Formulação da fonte" ou "Formulação da parceira"; sem `origin`, nada muda.
- Texto da definição: `**Curta:** <short>` e, se houver, linha em branco e `**Longa:** <long>`.
- A tela consulta `GET /api/zetels/[id]/concepts?name=` e oferece criar ou acrescentar, como `ConceptCard`.
- **Escrever a minha** abre o campo da formulação do Igor no mesmo formulário.
- **Virar nota** abre `NoteCard` do tipo `elaborada`, com a pergunta em `perguntas`, a resposta em `initialRespostas` e `modelo: 'estudo-ativo'`, e salva pela rota atual de notas.

- [ ] **Step 1: testes:** o arquivo criado tem "Sua formulação", "Formulação da fonte", **Curta** e **Longa**; acrescentar preserva o conteúdo anterior byte a byte, exceto `updated_at`; definição enviada pelo cliente é ignorada; `definitionIndex` inexistente dá 400; as saídas atuais de chat e relatório não mudam.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar e rodar.** Esperado: PASS.
- [ ] **Step 4: E2E:** responder, salvar conceito, conferir o `.md` no vault temporário.
- [ ] **Step 5: commit** `feat(reader): save concepts and notes from interruptions`.

---

### Tarefa 12: Chat embaixo do visual

Perfil: STANDARD.

**Files:** Modify `components/ChatPanel.tsx`, `app/api/zetels/[id]/chat/route.ts`, `lib/chat-prompt.ts`, `StudyReader.tsx`, `reader.css`, o E2E. Test `tests/unit/chat-prompt/reading-passage.test.ts`, `tests/integration/reader/chat-passage.test.ts`.

**Interfaces — Produces:** `ChatPanel` ganha três propriedades opcionais:

```ts
passage?: string | null;                          // trecho atual, candidato
draft?: { text: string; token: number } | null;   // preenche o campo e foca; nunca envia
onActivity?: () => void;                          // digitar, focar o campo ou ligar o microfone
```

Decisões:
- O corpo do chat ganha `passageText`, até 2.000 caracteres. O servidor o confere com `verifyPdfSelection` contra a página em foco e usa o próprio recorte. Sem correspondência, descarta e o turno segue.
- No prompt, o trecho entra em `ReadingLocationContext.passage`, dentro de delimitadores e rotulado como dado. Seleção explícita de PDF continua no caminho atual e tem prioridade.
- `passage` é lido por ref no envio, como `pdfFocusRef`, e não cria indicador nem foca o campo.
- PDF envia `focus` com a página; Markdown envia `currentPageIndex` com `pageIndex` da unidade.
- `onActivity` chama `pause()`. **Conversar sobre isto** fecha a janela sem retomar e usa `draft` com a pergunta, a resposta e "Quero conversar sobre isto."
- Divisória entre visual e chat por arraste e por ↑/↓ (`role="separator"`), de 0,3 a 0,8. Chat recolhível continua montado, para não perder resposta em andamento. Até 860 px, abre como folha sobreposta.

- [ ] **Step 1: testes:** trecho verificado aparece no prompt com o texto do servidor; trecho inventado não aparece; sem `passageText`, o prompt é idêntico ao atual; o log não contém o trecho.
- [ ] **Step 2: rodar.** Esperado: FAIL.
- [ ] **Step 3: implementar e rodar**, incluindo os testes atuais do chat. Esperado: PASS.
- [ ] **Step 4: E2E:** digitar no chat pausa a leitura; **Conversar sobre isto** preenche o campo sem enviar; recolher e abrir preserva o texto digitado; a 800 px de largura, os três painéis continuam alcançáveis.
- [ ] **Step 5: commit** `feat(reader): keep the chat beside the reading`.

---

### Tarefa 13: Material real e aceite

Perfil: FULL (fechamento da entrega).

**Files:** Modify `docs/PRODUCT_VISION.md`, `.agent/ARCHITECTURE.md`, `.agent/PROJECT_CONTEXT.md`. No vault, fora do Git: `zetels/<slug>/roteiros/<material>/`.

- [ ] **Step 1: o Igor escolhe o material**, com 10 a 15 páginas e texto extraível.
- [ ] **Step 2: produzir o roteiro** com ao menos uma `scene`, uma `figure` e uma interrupção por bloco de 150 a 400 palavras. Escrever perguntas e definições antes dos visuais. Anotar o tempo gasto, que alimenta o guia da entrega 3.
- [ ] **Step 3: rodar** `pnpm roteiro:check <slug>`. Esperado: nenhum erro e nenhum trecho perdido.
- [ ] **Step 4: emenda da visão** com a frase de §14, e arquitetura atualizada com tabelas, rotas e pasta `roteiros/`.
- [ ] **Step 5: gates FULL** e `pnpm test:e2e:curator`. Esperado: tudo verde.
- [ ] **Step 6: aceite com o Igor**, os cinco itens de "Pronto quando" da entrega 1. Para o item 4, usar uma chave inválida só em um `ZETEL_HOME` temporário. Avaliação real pela OpenRouter é uso normal do app pelo Igor, não teste automático.
- [ ] **Step 7: registrar** o que ele quer mudar em ritmo, frequência e aparência, e commit `docs: record active study delivery 1`.

## Fora desta entrega

Voz, botões Animar/Imagem/Definir, `extras.json`, apostila e guia de produção. O esquema já aceita `mode: 'voz'` para não exigir migration na entrega 2.
