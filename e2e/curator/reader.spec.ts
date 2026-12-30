import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { buildFixturePdf } from '../../tests/helpers/pdf-fixture';

/** Leitor com faixa, Markdown e PDF (SPEC-023 tarefas 003 e 004). Mesmo servidor offline do curador. */
const VAULT = join(process.env.ZETEL_E2E_CURATOR_ROOT!, 'vault');

const MATERIAL = `# Entalpia e calor

A entalpia é uma grandeza de estado que soma a energia interna ao produto da pressão pelo volume. Ela aparece sempre que um processo acontece em pressão constante, situação comum em laboratórios abertos, caldeiras e trocadores. Por ser função de estado, só importam os estados inicial e final, e nunca o caminho percorrido entre eles. Isso permite somar etapas, usar tabelas prontas e comparar reações que seriam difíceis de medir diretamente. Em sistemas abertos, a entalpia também acompanha a matéria que entra e sai, e por isso aparece no balanço de turbinas, bombas, compressores e trocadores ligados em série.

Em um processo isobárico, a variação $\\Delta H = \\frac{Q_p}{n}$ mede o calor trocado, e a **energia interna**, sozinha, não basta para descrever o sistema porque existe trabalho de expansão contra a vizinhança.

$$
\\Delta H = \\int_{T_1}^{T_2} c_p \\, dT
$$

### Valores comuns

| Substância | c_p | Unidade |
| --- | --- | --- |
| Água | 4,18 | kJ/kg K |
| Ar | 1,00 | kJ/kg K |
| Ferro | 0,45 | kJ/kg K |
| Cobre | 0,39 | kJ/kg K |

Depois da tabela, o texto continua com um parágrafo que usa \`calor(m, dT)\` no meio da frase e segue até ocupar mais de uma linha na largura normal da coluna de leitura.

\`\`\`python
def calor(m, dT, cp=4.18):
    # energia em kJ
    return m * cp * dT
\`\`\`

- Primeiro item da lista, curto.
- Segundo item da lista, bem mais comprido, para quebrar em duas linhas e provar que a faixa acompanha o recuo da lista sem se perder.
  - Item interno com $x^2 + y^2$ na mesma linha.
- Terceiro item.

> Uma citação também precisa ser lida linha por linha, sem pular palavras.

Veja a [documentação](https://example.invalid/doc), volte aos [valores](#valores-comuns) ou abra [outro arquivo](outro.md).

## Segunda seção

Texto curto da segunda seção.

## Terceira seção

Fim do material.
`;

async function createZetel(request: APIRequestContext, name: string, files: Record<string, string | Buffer>) {
  mkdirSync(VAULT, { recursive: true });
  // O servidor fecha conexões ociosas: a primeira chamada do teste pode cair numa que está fechando.
  expect((await request.post('/api/vault', { data: { path: VAULT }, maxRetries: 2 })).ok()).toBe(true);
  const created = await request.post('/api/zetels', { data: { displayName: name } });
  expect(created.status()).toBe(201);
  const { zetel } = (await created.json()) as { zetel: { id: string; slug: string } };
  for (const [filename, data] of Object.entries(files)) {
    const mimeType = filename.endsWith('.pdf') ? 'application/pdf' : 'text/markdown';
    const res = await request.post(`/api/zetels/${zetel.id}/files`, {
      multipart: { file: { name: filename, mimeType, buffer: Buffer.from(data) } },
    });
    expect(res.status()).toBe(201);
  }
  expect((await request.post(`/api/zetels/${zetel.id}/process`)).ok()).toBe(true);
  return zetel;
}

/** Abre pelo botão **Ler** da aba Fontes, com transições desligadas para medir posições finais. */
async function openReader(page: Page, slug: string, filename: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/zetel/${slug}?painel=arquivos`);
  await page.getByRole('button', { name: `Ler ${filename}` }).click();
  await expect(page).toHaveURL(/view=leitor&file=/);
}

const reader = (page: Page) => page.getByTestId('study-reader');
const line = (page: Page) => page.getByTestId('reader-line');
const attr = async (page: Page, name: string) => (await reader(page).getAttribute(name))!;

/** Palavras do texto na ordem do DOM, com a caixa na tela, contadas sem usar o código do leitor. */
function screenWords(page: Page) {
  return page.getByTestId('reader-text').evaluate((root) => {
    const skip = '.katex, .katex-display, .table-wrap, .code-block, pre, img';
    const out: { text: string; top: number; bottom: number; left: number; right: number }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement!.closest(skip)) continue;
      for (const m of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const r = range.getClientRects()[0];
        out.push({ text: m[0], top: r.top, bottom: r.bottom, left: r.left, right: r.right });
      }
    }
    return out;
  });
}

/** Índice, em `screenWords`, da primeira palavra dentro da linha marcada. */
async function wordInLine(page: Page): Promise<number> {
  const box = (await line(page).boundingBox())!;
  return (await screenWords(page)).findIndex((w) => {
    const mid = (w.top + w.bottom) / 2;
    return mid > box.y && mid < box.y + box.height;
  });
}

test.describe('leitor de Markdown', () => {
  let slug: string;
  // Um estudo por teste: a posição guardada por um mudaria a abertura do seguinte.
  test.beforeEach(async ({ request }) => {
    slug = (await createZetel(request, 'Leitor', { 'entalpia.md': MATERIAL })).slug;
  });

  test('Ler abre a faixa na primeira linha; teclado e clique movem a leitura', async ({ page }) => {
    await openReader(page, slug, 'entalpia.md');
    await expect(page.getByTestId('reader-band')).toBeVisible({ timeout: 60_000 });
    await expect(line(page)).toHaveAttribute('data-text', 'Entalpia e calor');
    const [first] = await screenWords(page);
    const band = (await page.getByTestId('reader-band').boundingBox())!;
    expect(first.text).toBe('Entalpia');
    expect(band.y).toBeLessThanOrEqual(first.top);
    expect(band.y + band.height).toBeGreaterThanOrEqual(first.bottom);

    await expect(reader(page)).toHaveAttribute('data-line', '0');
    await page.keyboard.press('ArrowDown');
    await expect(reader(page)).toHaveAttribute('data-line', '1');
    await page.keyboard.press('ArrowUp');
    await expect(reader(page)).toHaveAttribute('data-line', '0');

    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    await expect(reader(page)).not.toHaveAttribute('data-line', '0'); // o ritmo avança sozinho
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');

    const target = (await screenWords(page)).find((w) => w.text === 'isobárico,')!;
    await page.mouse.click(target.left + 5, (target.top + target.bottom) / 2);
    await expect(line(page)).toHaveAttribute('data-text', /isobárico,/);
  });

  test('cada linha medida cobre exatamente as suas palavras na tela', async ({ page, request }) => {
    for (const width of [1280, 390]) {
      const { slug } = await createZetel(request, `Leitor ${width}`, { 'entalpia.md': MATERIAL });
      await page.setViewportSize({ width, height: 800 });
      await openReader(page, slug, 'entalpia.md');
      await expect(line(page)).toBeVisible({ timeout: 60_000 });
      const count = Number(await attr(page, 'data-lines'));
      expect(count).toBeGreaterThan(15);

      const seen: string[] = [];
      const heights: number[] = [];
      let atomics = 0;
      for (let k = 0; k < count; k++) {
        await expect(reader(page)).toHaveAttribute('data-line', String(k));
        const box = (await line(page).boundingBox())!;
        const view = (await page.getByRole('region', { name: 'Texto' }).boundingBox())!;
        expect(box.y).toBeGreaterThan(view.y); // a rolagem acompanha a leitura
        expect(box.y).toBeLessThan(view.y + 0.85 * view.height);
        const inside = (await screenWords(page)).filter((w) => {
          const mid = (w.top + w.bottom) / 2;
          return mid > box.y && mid < box.y + box.height;
        });
        const text = (await line(page).getAttribute('data-text'))!;
        if ((await line(page).getAttribute('data-atomic')) === 'true') {
          atomics++;
          expect(inside).toEqual([]);
        } else {
          heights.push(box.height);
          expect(inside.map((w) => w.text).join('')).toBe(text.replace(/\s+/g, ''));
          for (const w of inside) {
            expect(w.top).toBeGreaterThanOrEqual(box.y - 1);
            expect(w.bottom).toBeLessThanOrEqual(box.y + box.height + 1);
          }
          seen.push(...inside.map((w) => w.text));
        }
        if (k < count - 1) await page.keyboard.press('ArrowDown');
      }
      expect(atomics).toBe(3); // fórmula em bloco, tabela e código
      expect(seen).toEqual((await screenWords(page)).map((w) => w.text));
      const median = [...heights].sort((a, b) => a - b)[heights.length >> 1];
      expect(Math.max(...heights)).toBeLessThanOrEqual(2 * median);
    }
  });

  test('zoom e largura nova mantêm a mesma palavra', async ({ page }) => {
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    const heading = (await page.getByTestId('reader-text').locator('h1').elementHandle())!;
    for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown');
    await expect(reader(page)).toHaveAttribute('data-line', '7');
    const word = await attr(page, 'data-word');
    // A palavra guardada é a primeira da linha: acha o índice dela na tela, fora do leitor.
    const index = await wordInLine(page);
    expect(index).toBeGreaterThan(0);
    const lines = await attr(page, 'data-lines');

    const holds = async () => {
      expect(await attr(page, 'data-word')).toBe(word);
      const box = (await line(page).boundingBox())!;
      const target = (await screenWords(page))[index];
      expect(await line(page).getAttribute('data-text')).toContain(target.text);
      expect(target.top).toBeGreaterThanOrEqual(box.y - 1);
      expect(target.bottom).toBeLessThanOrEqual(box.y + box.height + 1);
    };
    for (let i = 0; i < 4; i++) await page.keyboard.press(']');
    await expect(reader(page)).not.toHaveAttribute('data-lines', lines);
    await holds();
    // O texto é o mesmo elemento: reescrevê-lo a cada linha perderia seleção, foco e imagens.
    expect(await heading.evaluate((el) => el.isConnected)).toBe(true);
    const zoomed = await attr(page, 'data-lines');
    await page.setViewportSize({ width: 600, height: 700 });
    await expect(reader(page)).not.toHaveAttribute('data-lines', zoomed);
    await holds();
  });

  test('aba oculta pausa e voltar não retoma', async ({ page }) => {
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    const setVisibility = (state: string) => page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
    await setVisibility('hidden');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
    await setVisibility('visible');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
  });

  test('seções: PgDn e PgUp trocam; a última linha abre a seção seguinte', async ({ page }) => {
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Segunda seção');
    await page.keyboard.press('Space'); // duas linhas curtas até a seção seguinte
    await expect(line(page)).toHaveAttribute('data-text', 'Terceira seção');
    await expect(line(page)).toHaveAttribute('data-text', 'Fim do material.');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false'); // fim: para sozinho
    await page.keyboard.press('PageUp');
    await expect(line(page)).toHaveAttribute('data-text', 'Segunda seção');
  });

  test('atalhos ficam fora de campos; H esconde a barra, que volta com o mouse e o foco', async ({ page }) => {
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.getByLabel('Linhas destacadas').focus();
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    // Com janela aberta, os atalhos são dela.
    await page.getByRole('region', { name: 'Texto' }).focus();
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<div id="janela" role="dialog" aria-modal="true"></div>');
    });
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    await page.evaluate(() => document.getElementById('janela')!.remove());
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await page.keyboard.press('PageUp');
    // Tecla segurada: liga uma vez, não alterna.
    await page.keyboard.down('Space');
    await page.keyboard.down('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    await page.keyboard.up('Space');
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
    // Link vazio não derruba o clique.
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.evaluate(() => {
      const link = document.createElement('a');
      link.href = '#';
      document.querySelector('.reader-text')!.append(link);
      link.click();
      link.remove();
    });
    expect(errors).toEqual([]);
    await page.getByLabel('Linhas destacadas').selectOption('5');
    await page.getByRole('button', { name: 'Aumentar ritmo' }).click();
    await expect(page.getByText('210 ppm')).toBeVisible();
    // Depois de um clique num botão, Espaço continua sendo ler e pausar.
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    await expect(page.getByText('210 ppm')).toBeVisible();
    await page.keyboard.press('Space');

    const play = page.getByRole('button', { name: 'Ler', exact: true });
    await page.mouse.move(640, 500);
    await page.keyboard.press('h');
    await expect(play).not.toBeInViewport();
    const top = (await reader(page).boundingBox())!;
    await page.mouse.move(640, top.y + 3);
    await expect(play).toBeInViewport();
    await page.mouse.move(640, 500);
    await expect(play).not.toBeInViewport();
    await play.focus();
    await expect(play).toBeInViewport();

    await page.reload();
    await expect(page.getByLabel('Linhas destacadas')).toHaveValue('5', { timeout: 60_000 });
    await expect(page.getByText('210 ppm')).toBeVisible();
  });

  test('links: externo em aba nova sem opener, âncora dentro do texto, relativo não sai do app', async ({ page, context }) => {
    await context.route('https://example.invalid/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>externo</title>' }));
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    const url = page.url();
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: 'documentação' }).click(),
    ]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe('https://example.invalid/doc');
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    await popup.close();

    await page.getByRole('link', { name: 'outro arquivo' }).click();
    await page.getByRole('link', { name: 'valores', exact: true }).click();
    await expect(line(page)).toHaveAttribute('data-text', 'Valores comuns');
    expect(page.url()).toBe(url);
    expect(context.pages()).toHaveLength(1);
  });
});

const PDF_LINES = [
  'A entalpia soma a energia interna ao produto',
  'da pressao pelo volume, e por isso aparece',
  'sempre que um processo segue isobarico.',
  'Gaveta, papel, jogo e quadro tem descendentes.',
  'O calor trocado iguala a variacao de entalpia.',
  'Fim da primeira pagina.',
];
const pdfCanvas = (page: Page) => page.getByTestId('reader-pdf').locator('canvas');
/** NaN no instante em que o canvas é trocado: `expect.poll` tenta de novo. */
const paperWidth = async (page: Page) => (await pdfCanvas(page).boundingBox())?.width ?? NaN;

/** Faixas de tinta do canvas, de cima para baixo, em pixels da tela: não usa nada do leitor. */
function inkRows(page: Page) {
  return pdfCanvas(page).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const rows: { top: number; bottom: number }[] = [];
    let inside = false;
    for (let y = 0; y < canvas.height; y++) {
      let ink = false;
      for (let x = 0; x < canvas.width && !ink; x++) ink = data[(y * canvas.width + x) * 4] < 128;
      const at = (row: number) => rect.top + (row * rect.height) / canvas.height;
      if (ink && !inside) rows.push({ top: at(y), bottom: 0 });
      if (ink) rows.at(-1)!.bottom = at(y + 1);
      inside = ink;
    }
    return rows;
  });
}

/** A linha marcada cobre a tinta da linha `k` e nenhuma outra. */
async function expectOnInk(page: Page, k: number) {
  const rows = await inkRows(page);
  expect(rows).toHaveLength(PDF_LINES.length);
  const box = (await line(page).boundingBox())!;
  expect(box.y).toBeLessThanOrEqual(rows[k].top);
  expect(box.y + box.height).toBeGreaterThanOrEqual(rows[k].bottom);
  // Faixa padrão de 3 linhas: cobre a atual e as vizinhas.
  const band = (await page.getByTestId('reader-band').boundingBox())!;
  expect(band.y).toBeLessThanOrEqual(rows[Math.max(k - 1, 0)].top);
  expect(band.y + band.height).toBeGreaterThanOrEqual(rows[Math.min(k + 1, rows.length - 1)].bottom);
  if (k > 0) expect(box.y).toBeGreaterThan((rows[k - 1].top + rows[k - 1].bottom) / 2);
  if (rows[k + 1]) expect(box.y + box.height).toBeLessThan((rows[k + 1].top + rows[k + 1].bottom) / 2);
}

test.describe('leitor de PDF', () => {
  test.use({ deviceScaleFactor: 2 });
  let zetel: { id: string; slug: string };
  const pdfRoute = '**/api/zetels/*/files/*/pdf';

  test.beforeEach(async ({ request }) => {
    zetel = await createZetel(request, 'Leitor PDF', {
      'livro.pdf': buildFixturePdf({ pages: [PDF_LINES, [], ['Terceira pagina.', 'Fim do livro.']] }),
      'branco.pdf': buildFixturePdf({ pages: [[], ['Depois do branco.']] }),
      'colunas.pdf': buildFixturePdf({ pages: [[
        { text: 'Rodape 1', x: 72, y: 40 },
        { text: 'esquerda um', x: 72, y: 720 }, { text: 'esquerda dois', x: 72, y: 704 },
        { text: 'esquerda tres', x: 72, y: 688 },
        { text: 'direita um', x: 330, y: 712 }, { text: 'direita dois', x: 330, y: 696 },
      ]] }),
      'imagem.pdf': buildFixturePdf({ pages: [[], []] }),
    });
  });

  test('a faixa cobre a tinta de cada linha; teclado e clique movem a leitura', async ({ page, request }) => {
    for (const width of [1280, 390]) {
      const { slug } = await createZetel(request, `Leitor PDF ${width}`, { 'livro.pdf': buildFixturePdf({ pages: [PDF_LINES] }) });
      await page.setViewportSize({ width, height: 800 });
      await openReader(page, slug, 'livro.pdf');
      await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[0], { timeout: 60_000 });
      await expect(page.getByTestId('reader-band')).toBeVisible();
      for (let k = 0; k < PDF_LINES.length; k++) {
        await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[k]);
        await expectOnInk(page, k);
        if (k < PDF_LINES.length - 1) await page.keyboard.press('ArrowDown');
      }
      const target = (await inkRows(page))[2];
      const paper = (await pdfCanvas(page).boundingBox())!;
      await page.mouse.click(paper.x + paper.width / 2, (target.top + target.bottom) / 2);
      await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[2]);
      expect(paper.width).toBeLessThanOrEqual(width);
    }
  });

  test('zoom e largura nova mantêm a palavra, a altura na tela e a nitidez', async ({ page }) => {
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await expect(reader(page)).toHaveAttribute('data-line', '3');
    const word = await attr(page, 'data-word');
    expect(Number(word)).toBeGreaterThan(0);

    const settled = async (width: number) => {
      await expect.poll(async () => Math.round((await paperWidth(page)) / 4)).toBe(Math.round(width / 4));
      expect(await attr(page, 'data-word')).toBe(word);
      await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[3]);
      await expectOnInk(page, 3);
      const density = await pdfCanvas(page).evaluate((el) => (el as HTMLCanvasElement).width / el.getBoundingClientRect().width);
      expect(density).toBeCloseTo(2, 1);
    };
    const base = (await pdfCanvas(page).boundingBox())!.width;
    await settled(base);
    const before = (await line(page).boundingBox())!;
    for (let i = 0; i < 10; i++) await page.keyboard.press(']');
    await settled(base * 2);
    const after = (await line(page).boundingBox())!;
    expect(Math.abs(after.y - before.y)).toBeLessThan(12);
    for (let i = 0; i < 13; i++) await page.keyboard.press('[');
    await settled(base * 0.7);
    await page.setViewportSize({ width: 390, height: 700 });
    await expect.poll(() => paperWidth(page)).toBeLessThan(base * 0.5);
    await expectOnInk(page, 3);
    expect(await attr(page, 'data-word')).toBe(word);
    // Página mais larga que a tela: a linha começa à vista.
    for (let i = 0; i < 13; i++) await page.keyboard.press(']');
    await expect.poll(() => paperWidth(page)).toBeGreaterThan(600);
    await page.keyboard.press('ArrowDown');
    await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[4]);
    await expectOnInk(page, 4);
    const paper = (await pdfCanvas(page).boundingBox())!;
    const textLeft = paper.x + (72 / 612) * paper.width;
    expect(textLeft).toBeGreaterThanOrEqual(0);
    expect(textLeft).toBeLessThan(100);
  });

  test('página em branco no meio espera e segue; virar rápido mostra a página certa', async ({ page }) => {
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Terceira pagina.');
    await expect.poll(async () => (await inkRows(page)).length).toBe(2);
    await page.keyboard.press('PageUp');
    await expect.poll(async () => (await inkRows(page)).length).toBe(0);
    await expect(line(page)).toHaveCount(0);
    await page.keyboard.press('PageUp');
    await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[0]);

    for (let k = 1; k < PDF_LINES.length; k++) await page.keyboard.press('ArrowDown');
    await expect(line(page)).toHaveAttribute('data-text', PDF_LINES.at(-1)!);
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await expect(reader(page)).toHaveAttribute('data-unit', '2');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    await expect(line(page)).toHaveAttribute('data-text', 'Fim do livro.');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
  });

  test('a espera da página vazia só conta depois que ela carrega', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(pdfRoute, async (route) => { await held; await route.continue(); });
    await openReader(page, zetel.slug, 'branco.pdf');
    await expect(page.getByText('Abrindo a página…')).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    await page.keyboard.press('ArrowDown'); // sem linhas ainda: não pula a página
    await page.waitForTimeout(5000); // mais que os 4 s da página vazia
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    release();
    await expect(pdfCanvas(page)).toBeVisible();
    const loaded = Date.now();
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    expect(Date.now() - loaded).toBeGreaterThan(3000);
    await expect(line(page)).toHaveAttribute('data-text', 'Depois do branco.');
  });

  test('colunas e rodapé: a faixa não atravessa a página e o clique acha a coluna', async ({ page }) => {
    await openReader(page, zetel.slug, 'colunas.pdf');
    await expect(line(page)).toHaveAttribute('data-text', 'Rodape 1', { timeout: 60_000 });
    const band = page.getByTestId('reader-band');
    const texts = ['Rodape 1', 'esquerda um', 'esquerda dois', 'esquerda tres', 'direita um', 'direita dois'];
    for (const text of texts) {
      await expect(line(page)).toHaveAttribute('data-text', text);
      expect((await band.boundingBox())!.height).toBeLessThan(100);
      if (text !== texts.at(-1)) await page.keyboard.press('ArrowDown');
    }
    const paper = (await pdfCanvas(page).boundingBox())!;
    const scale = paper.width / 612;
    const click = (x: number, y: number) => page.mouse.click(paper.x + x * scale, paper.y + (792 - y) * scale);
    await click(100, 708);
    await expect(line(page)).toHaveAttribute('data-text', 'esquerda dois');
    await click(350, 716);
    await expect(line(page)).toHaveAttribute('data-text', 'direita um');
    // Vão entre linhas da direita, na altura de uma linha da esquerda.
    await click(350, 707);
    await expect(line(page)).toHaveAttribute('data-text', 'direita dois');
  });

  test('PDF sem texto abre sem faixa nem ritmo e navega página a página', async ({ page }) => {
    await openReader(page, zetel.slug, 'imagem.pdf');
    await expect(page.getByText('Este PDF não tem texto; a leitura guiada não funciona nele')).toBeVisible({ timeout: 60_000 });
    await expect(pdfCanvas(page)).toBeVisible();
    await expect(page.getByTestId('reader-band')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ler', exact: true })).toBeDisabled();
    await page.keyboard.press('Space');
    await page.keyboard.press('+');
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
    await expect(page.getByText('200 ppm')).toBeVisible();
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await expect(page.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
    await page.getByRole('button', { name: 'Página anterior' }).click();
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
  });

  test('PDF que não carrega mostra o erro e pausa', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(pdfRoute, async (route) => { await held; await route.fulfill({ status: 500, body: '' }); });
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(reader(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
    release();
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível abrir esta página do PDF' })).toBeVisible();
    await expect(reader(page)).toHaveAttribute('data-playing', 'false');
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível abrir esta página do PDF' })).toBeVisible();
    await page.unroute(pdfRoute);
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(pdfCanvas(page)).toBeVisible();
    await page.keyboard.press('PageUp');
    await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[0]);
  });

  test('a visão ?view=pdf continua abrindo e trocando de página', async ({ page }) => {
    await openReader(page, zetel.slug, 'livro.pdf');
    await page.goto(page.url().replace('view=leitor', 'view=pdf'));
    const old = page.getByRole('region', { name: 'Leitor PDF: livro.pdf' });
    await expect(old.getByText('de 3')).toBeVisible({ timeout: 60_000 });
    await expect(old.locator('.textLayer')).toContainText(PDF_LINES[0]);
    await old.getByRole('button', { name: 'Próxima página' }).click();
    await old.getByRole('button', { name: 'Próxima página' }).click();
    await expect(old.locator('.textLayer')).toContainText('Terceira pagina.');
  });
});

test.describe('guardar onde parou', () => {
  const NOTICE = 'O material mudou; recomecei do início';
  const FAILED = 'Não consegui guardar sua posição';
  const patches = '**/api/zetels/*/reader/*/progress';

  // `next dev` compila a rota no primeiro uso: a gravação de saída chegaria depois da leitura da página recarregada.
  test.beforeAll(async ({ request }) => {
    expect((await request.patch('/api/zetels/x/reader/x/progress', { data: {} })).ok()).toBe(false);
  });

  /** Progresso que o servidor guardou para o material aberto em `page`. */
  async function stored(page: Page, request: APIRequestContext, zetelId: string) {
    const fileId = new URL(page.url()).searchParams.get('file')!;
    const body = await (await request.get(`/api/zetels/${zetelId}/reader/${fileId}`)).json();
    return body.progress as { unit: string; word: number; read: Record<string, [number, number][]> } | null;
  }
  async function replaceSource(request: APIRequestContext, zetel: { id: string; slug: string }, filename: string, text: string) {
    writeFileSync(join(VAULT, 'zetels', zetel.slug, 'arquivos', filename), text);
    expect((await request.post(`/api/zetels/${zetel.id}/process`)).ok()).toBe(true);
  }

  test('recarregar volta à mesma palavra; abrir sem ler não grava; salto não conta como lido', async ({ page, request }) => {
    test.setTimeout(180_000); // quatro aberturas do leitor e a espera dos 5 s
    const zetel = await createZetel(request, 'Posição', { 'entalpia.md': MATERIAL });
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
    await expect(reader(page)).toHaveAttribute('data-line', '6');
    const word = await attr(page, 'data-word');
    const text = (await line(page).getAttribute('data-text'))!;
    await page.reload(); // antes dos 5 s: quem grava é o pagehide
    await expect(line(page)).toHaveAttribute('data-text', text, { timeout: 60_000 });
    expect(await attr(page, 'data-word')).toBe(word);
    await expect(page.getByText(NOTICE)).toHaveCount(0);

    const first = (await stored(page, request, zetel.id))!;
    expect(first.word).toBe(Number(word));
    expect(first.read[first.unit]).toHaveLength(1); // seis linhas seguidas são um trecho só
    expect(first.read[first.unit][0][0]).toBe(0);

    // Abrir e sair sem ler: nada a gravar, mesmo com outra largura e depois do intervalo de 5 s.
    let sent = 0;
    page.on('request', (req) => { if (req.method() === 'PATCH') sent++; });
    await page.setViewportSize({ width: 600, height: 700 });
    await page.waitForTimeout(5500);
    await page.reload();
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    expect(await attr(page, 'data-word')).toBe(word);
    expect(sent).toBe(0);

    // Salto muda a posição, não o que foi lido. Sair por dentro do app também grava.
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Terceira seção');
    // Clique depois da troca de seção: só a saída grava esta linha.
    await page.getByTestId('reader-text').getByText('Fim do material.').click();
    await expect(line(page)).toHaveAttribute('data-text', 'Fim do material.');
    const url = page.url();
    await page.locator('.reader-bar a').first().click();
    await expect(reader(page)).toHaveCount(0);
    await page.goto(url);
    await expect(line(page)).toHaveAttribute('data-text', 'Fim do material.', { timeout: 60_000 });
    const jumped = (await stored(page, request, zetel.id))!;
    expect(jumped.read).toEqual(first.read);
    expect(jumped.unit).not.toBe(first.unit);
  });

  test('pausar grava na hora o que o relógio leu', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Pausa', { 'entalpia.md': MATERIAL });
    // Sem a gravação periódica, só a pausa pode gravar.
    await page.addInitScript(() => {
      const real = window.setInterval;
      window.setInterval = ((run: TimerHandler, ms?: number) => (ms === 5000 ? 0 : real(run, ms))) as typeof setInterval;
    });
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Space');
    await expect(reader(page)).not.toHaveAttribute('data-line', '0');
    const saved = page.waitForResponse((res) => res.request().method() === 'PATCH');
    await page.keyboard.press('Space');
    expect((await saved).status()).toBe(204);
    const progress = (await stored(page, request, zetel.id))!;
    expect(progress.word).toBe(Number(await attr(page, 'data-word')));
    expect(progress.read[progress.unit][0][1]).toBeGreaterThan(0);
  });

  test('fonte trocada: seção que sumiu recomeça com aviso; texto encurtado fica na última linha', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Fonte trocada', { 'a.md': '# Um\n\nTexto.\n\n# Dois\n\nPalavras que vão sumir.\n' });
    await openReader(page, zetel.slug, 'a.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await page.keyboard.press('ArrowDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Palavras que vão sumir.');

    await replaceSource(request, zetel, 'a.md', '# Um\n\nTexto.\n\n# Dois\n');
    await page.reload();
    await expect(line(page)).toHaveAttribute('data-text', 'Dois', { timeout: 60_000 });
    await expect(page.getByRole('status').filter({ hasText: 'O material mudou; continuei do fim deste trecho' })).toBeVisible();

    await replaceSource(request, zetel, 'a.md', '# Novo\n\nOutro texto.\n');
    await page.reload();
    await expect(page.getByRole('status').filter({ hasText: NOTICE })).toBeVisible({ timeout: 60_000 });
    await expect(line(page)).toHaveAttribute('data-text', 'Novo');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await page.reload();
    await expect(line(page)).toHaveAttribute('data-text', 'Outro texto.', { timeout: 60_000 });
    await expect(page.getByText(NOTICE)).toHaveCount(0);
  });

  test('falha avisa, a leitura segue e a próxima gravação leva tudo', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Gravação falha', { 'entalpia.md': MATERIAL });
    await page.route(patches, (route) => route.fulfill({ status: 500, body: '' }));
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    const before = (await line(page).boundingBox())!;
    await page.keyboard.press('ArrowDown');
    const notice = page.getByRole('status').filter({ hasText: FAILED });
    await expect(notice).toBeVisible();
    await page.keyboard.press('ArrowUp');
    expect((await line(page).boundingBox())!.y).toBe(before.y); // o aviso não empurra o texto
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(reader(page)).toHaveAttribute('data-line', '2');
    expect(await stored(page, request, zetel.id)).toBeNull();
    await page.unroute(patches);
    await expect(notice).toHaveCount(0);
    const progress = (await stored(page, request, zetel.id))!;
    expect(progress.word).toBe(Number(await attr(page, 'data-word')));
    expect(progress.read[progress.unit]).toHaveLength(1);
    expect(progress.read[progress.unit][0][0]).toBe(0);
  });

  test('trecho recusado não barra os seguintes; voltar de seção não grava o começo dela', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Gravação recusada', { 'entalpia.md': MATERIAL });
    const bodies: { unit: string; word: number; read: Record<string, unknown> }[] = [];
    await page.route(patches, (route) => {
      bodies.push(route.request().postDataJSON());
      return bodies.length === 1 ? route.fulfill({ status: 400, json: {} }) : route.continue();
    });
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('PageDown'); // grava, e é recusada
    await expect(page.getByRole('status').filter({ hasText: FAILED })).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    await expect.poll(async () => (await stored(page, request, zetel.id))?.word).toBe(Number(await attr(page, 'data-word')));
    const [refused, ...later] = bodies;
    expect(Object.keys(refused.read)).toHaveLength(1);
    for (const body of later) {
      expect(body.read).toEqual({});
      if (body.unit === refused.unit) continue;
      expect(body.word).toBeGreaterThan(0);
    }
  });

  test('gravação lenta: uma por vez, e a posição mais nova vence', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Gravação lenta', { 'entalpia.md': MATERIAL });
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let open = 0;
    let most = 0;
    await page.route(patches, async (route) => {
      most = Math.max(most, ++open);
      await held;
      const response = await route.fetch();
      open--; // antes de a tela receber a resposta e mandar a seguinte
      await route.fulfill({ response });
    });
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await expect.poll(() => open).toBe(1);
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Terceira seção');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(5500);
    expect(open).toBe(1);
    release();
    await expect.poll(async () => (await stored(page, request, zetel.id))?.word).toBe(Number(await attr(page, 'data-word')));
    expect((await stored(page, request, zetel.id))!.unit).toBe('entalpia--terceira-secao');
    expect(most).toBe(1);
  });

  test('PDF: volta à página; a em branco conta como lida se o relógio esperou', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Posição PDF', {
      'livro.pdf': buildFixturePdf({ pages: [['Um.'], [], [], ['Quatro.', 'Fim.']] }),
      'imagem.pdf': buildFixturePdf({ pages: [[], [], []] }),
    });
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await page.keyboard.press('Space');
    await expect(reader(page)).toHaveAttribute('data-unit', '2');
    await page.keyboard.press('Space');
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Quatro.');
    await page.keyboard.press('ArrowDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Fim.');
    await page.reload();
    await expect(line(page)).toHaveAttribute('data-text', 'Fim.', { timeout: 60_000 });
    expect((await stored(page, request, zetel.id))!.read).toEqual({ p2: [[0, 1]], p4: [[0, 0.5]] });

    await openReader(page, zetel.slug, 'imagem.pdf');
    await expect(pdfCanvas(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await page.reload();
    await expect(reader(page)).toHaveAttribute('data-unit', '1', { timeout: 60_000 });
  });
});

test('fórmula hostil dentro de link não cobre os controles', async ({ page, request }) => {
  const zetel = await createZetel(request, 'Hostil', {
    'hostil.md': '# Hostil\n\nAntes.\n\n[$\\rule[-500em]{2000em}{1000em}$](https://example.invalid)\n\n'
      + '[$\\smash{\\rule[-500em]{2000em}{1000em}}$](https://example.invalid)\n\nDepois.\n',
  });
  await openReader(page, zetel.slug, 'hostil.md');
  await expect(line(page)).toBeVisible({ timeout: 60_000 });
  const url = page.url();
  // A caixa existe mesmo e passa da tela inteira.
  const rule = page.getByTestId('reader-text').locator('.katex .rule').last();
  expect((await rule.boundingBox())!.width).toBeGreaterThan(10_000);
  await rule.evaluate((el) => el.scrollIntoView({ block: 'center' }));

  const controls = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.reader-bar :is(a, button, select, input), .rail a, .topbar a')]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          name: el.getAttribute('aria-label') ?? el.textContent,
          reachable: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
        };
      }));
  expect(controls.length).toBeGreaterThan(8);
  expect(controls.filter((c) => !c.reachable)).toEqual([]);
  await page.getByRole('button', { name: 'Ler', exact: true }).click();
  await expect(reader(page)).toHaveAttribute('data-playing', 'true');
  expect(page.url()).toBe(url);
});

test('falhas: 500 sem JSON tem nova tentativa; processar roda uma vez e não entra em laço', async ({ page, request }) => {
  const zetel = await createZetel(request, 'Falhas', { 'curto.md': '# Curto\n\nTexto.\n' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const route = `**/api/zetels/${zetel.id}/reader/*`;

  await page.route(route, (r) => r.fulfill({ status: 500, body: '' }));
  await openReader(page, zetel.slug, 'curto.md');
  await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível abrir este material.' })).toBeVisible({ timeout: 60_000 });
  await page.unroute(route);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(line(page)).toHaveAttribute('data-text', 'Curto');

  let loads = 0;
  let processed = 0;
  await page.route(route, (r) => {
    loads++;
    return r.fulfill({ status: 409, json: { failure: 'needs_processing', file: { filename: 'curto.md', kind: 'markdown' } } });
  });
  await page.route(`**/api/zetels/${zetel.id}/process`, (r) => {
    processed++;
    return r.fulfill({ json: { result: {} } });
  });
  await page.reload();
  await expect(page.getByText('Este material precisa ser processado')).toBeVisible({ timeout: 60_000 });
  const before = loads;
  await page.getByRole('button', { name: 'Processar agora' }).click();
  await expect(page.getByText('continua indisponível')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Processar agora' })).toHaveCount(0);
  expect(processed).toBe(1);
  expect(loads).toBe(before + 1);
  expect(errors).toEqual([]);
});

test('lista de estudos: o clique avisa que está abrindo, e repetir não recomeça', async ({ page, request }) => {
  test.setTimeout(180_000);
  const { slug } = await createZetel(request, 'Abertura lenta', { 'a.md': '# A\n\nTexto.\n' });
  let requests = 0;
  let release = () => {};
  let held = Promise.resolve();
  const hold = () => { held = new Promise<void>((resolve) => { release = resolve; }); };
  await page.route(`**/zetel/${slug}?**`, async (route) => {
    // A pré-busca do atalho "Retomar" não é um clique.
    if (!route.request().headers()['next-router-prefetch']) requests++;
    await held;
    await route.continue();
  });

  await page.goto('/zetel');
  await expect(page.locator('.home-hello h1')).not.toHaveText('Olá!');
  hold();
  const study = page.locator('.zetel-row', { hasText: 'Abertura lenta' }).locator('.zetel-open');
  await study.click();
  await expect(study).toContainText('Abrindo…');
  await study.click();
  await study.click();
  expect(requests).toBe(1);
  release();
  await expect(page).toHaveURL(new RegExp(`/zetel/${slug}$`), { timeout: 60_000 });

  await page.goto('/zetel');
  await expect(page.locator('.home-hello h1')).not.toHaveText('Olá!'); // a saudação muda quando a página já responde a cliques
  hold();
  await page.getByRole('link', { name: 'Retomar Abertura lenta' }).click();
  await expect(page.getByRole('link', { name: 'Abrindo Abertura lenta…' })).toBeVisible();
  release();
  await expect(page).toHaveURL(new RegExp(`/zetel/${slug}$`), { timeout: 60_000 });
});
