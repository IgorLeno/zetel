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

interface Place { unit: number; quote: string }
type AnchorOf = (place: Place) => Record<string, unknown>;
/** Escreve o roteiro como a sessão de produção faz: direto no vault. */
async function writeScript(
  request: APIRequestContext, zetel: { id: string; slug: string }, filename: string,
  build: (anchor: AnchorOf) => { concepts: unknown[]; cues: unknown[] },
  files: Record<string, string | Buffer> = {},
) {
  const list = await (await request.get(`/api/zetels/${zetel.id}/files`)).json();
  const { id } = (list.files as { id: string; filename: string }[]).find((f) => f.filename === filename)!;
  const { file, units } = await (await request.get(`/api/zetels/${zetel.id}/reader/${id}`)).json();
  const anchor: AnchorOf = ({ unit, quote }) =>
    (units[unit].pageNumber ? { page: units[unit].pageNumber, quote } : { anchor: units[unit].unit, quote });
  const dir = join(VAULT, 'zetels', zetel.slug, 'roteiros', filename.replace(/\.\w+$/, ''));
  for (const [path, data] of Object.entries({
    ...files,
    'roteiro.json': JSON.stringify({
      schema: 'zetel.roteiro/1', revision: 1, source: { file: filename, content_hash: file.contentHash }, ...build(anchor),
    }),
  })) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), data);
  }
}

test.describe('visual ao lado do texto', () => {
  /** Mostra o que recebe do leitor e avisa clique; `ready: false` nunca diz que está pronta. */
  const scene = (ready = true) => `<!DOCTYPE html><meta charset="utf-8"><title>Cena</title>
    <button>Mexer</button><input type="range" aria-label="Temperatura"><pre id="log"></pre>
    <script>
      addEventListener('message', (e) => { log.textContent += [e.data.type, e.data.theme].filter(Boolean).join('=') + '\\n'; });
      document.querySelector('button').onclick = () => parent.postMessage({ type: 'zetel:scene-interaction' }, '*');
      ${ready ? "parent.postMessage({ type: 'zetel:scene-ready' }, '*');" : ''}
    </script>`;
  const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

  /** Escreve um roteiro só de visuais. */
  const writeVisuals = (
    request: APIRequestContext, zetel: { id: string; slug: string }, filename: string,
    visuals: { id: string; start: Place; end?: Place; kind: string; asset: string; alt: string; credit?: string }[],
    files: Record<string, string | Buffer>,
  ) => writeScript(request, zetel, filename, (anchor) => ({
    concepts: [],
    cues: visuals.map((v) => ({ ...v, type: 'visual', purpose: 'teste', start: anchor(v.start), end: v.end && anchor(v.end) })),
  }), files);
  const SCENE = {
    id: 'cena', kind: 'scene', asset: 'cenas/cena.html', alt: 'Partículas se afastam com o calor',
    start: { unit: 0, quote: 'laboratórios abertos, caldeiras' }, end: { unit: 0, quote: 'percorrido entre eles' },
  };
  const IMAGE = {
    id: 'foto', kind: 'figure', asset: 'imagens/foto.png', alt: 'Trocador de calor', credit: 'Figura 1, página 3',
    start: { unit: 0, quote: 'processo isobárico, a variação' },
  };
  async function study(request: APIRequestContext, html = scene(), visuals: Parameters<typeof writeVisuals>[3] = [IMAGE, SCENE]) {
    const zetel = await createZetel(request, 'Visual', { 'entalpia.md': MATERIAL });
    await writeVisuals(request, zetel, 'entalpia.md', visuals, { 'cenas/cena.html': html, 'imagens/foto.png': PIXEL });
    return zetel;
  }
  const stage = (page: Page) => page.getByTestId('visual-stage');
  const frame = (page: Page) => stage(page).frameLocator('iframe');
  /** Clica na palavra, que é única no material. */
  async function clickWord(page: Page, text: string) {
    const find = async () => (await screenWords(page)).find((w) => w.text === text)!;
    const { top } = await find();
    // A palavra pode estar fora da vista.
    await page.getByRole('region', { name: 'Texto' }).evaluate((el, y) => {
      el.scrollTop += y - el.getBoundingClientRect().top - el.clientHeight / 2;
    }, top);
    const word = await find();
    await page.mouse.click(word.left + 5, (word.top + word.bottom) / 2);
    await expect(line(page)).toHaveAttribute('data-text', new RegExp(text));
  }
  const showScene = async (page: Page) => {
    await clickWord(page, 'laboratórios');
    await expect(frame(page).getByRole('button', { name: 'Mexer' })).toBeVisible();
  };

  test('troca na linha certa por seta, volta, relógio e clique, sem recarregar a cena a cada linha', async ({ page, request }) => {
    const { slug } = await study(request);
    let sceneLoads = 0;
    page.on('request', (req) => { if (req.url().endsWith('/assets/cenas/cena.html')) sceneLoads++; });
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await expect(stage(page)).toHaveText('Entalpia e calor'); // sem visual: só o título da seção

    const walk = async (key: string, count: number) => {
      const seen: { text: string; visual: string | null }[] = [];
      for (let i = 0; i < count; i++) {
        seen.push({ text: (await line(page).getAttribute('data-text'))!, visual: await stage(page).getAttribute('data-visual') });
        const k = await attr(page, 'data-line');
        await page.keyboard.press(key);
        await expect(reader(page)).not.toHaveAttribute('data-line', k);
      }
      return seen;
    };
    const down = await walk('ArrowDown', 14);
    const has = (word: string) => down.findIndex((l) => l.text.split(' ').includes(word));
    const [first, last, photo] = [has('laboratórios'), has('eles.'), has('isobárico,')];
    expect(first).toBeGreaterThan(0);
    expect(last).toBeGreaterThan(first);
    expect(photo).toBeGreaterThan(last + 1);
    expect(down.map((l) => l.visual)).toEqual(down.map((_, k) =>
      (k >= first && k <= last ? 'cena' : k >= photo ? 'foto' : null)));
    expect(sceneLoads).toBe(1);
    await expect(stage(page).getByRole('img', { name: 'Trocador de calor' })).toBeVisible();
    await expect(stage(page).getByText('Figura 1, página 3')).toBeVisible();

    const up = await walk('ArrowUp', 14);
    expect(up.slice(1).reverse()).toEqual(down.slice(1));
    expect(sceneLoads).toBe(2);

    // Sem fim, o visual segue na seção seguinte.
    await page.keyboard.press('PageDown');
    await expect(line(page)).toHaveAttribute('data-text', 'Segunda seção');
    await expect(stage(page)).toHaveAttribute('data-visual', 'foto');
    await page.keyboard.press('PageUp');
    await expect(stage(page)).toHaveText('Entalpia e calor');

    await showScene(page);
    await clickWord(page, 'eles.');
    await expect(stage(page)).toHaveAttribute('data-visual', 'cena');
    await page.keyboard.press('Space');
    await expect(stage(page)).not.toHaveAttribute('data-visual', 'cena');
    await expect(line(page)).toHaveAttribute('data-text', down[last + 1].text);
  });

  test('mexer na cena pausa; a leitura volta pelo mouse e pelo teclado; só a cena atual é ouvida', async ({ page, request }) => {
    const { slug } = await study(request);
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await showScene(page);
    const resume = page.getByRole('button', { name: 'Continuar leitura' });
    const playing = (value: boolean) => expect(reader(page)).toHaveAttribute('data-playing', String(value));
    const slow = page.getByLabel('Ritmo em palavras por minuto');
    await slow.fill('100');
    await slow.blur();

    await page.keyboard.press('Space');
    await playing(true);
    // Mensagem da própria página e de outro iframe: ignoradas.
    await page.evaluate(async () => {
      const message = { type: 'zetel:scene-interaction' };
      window.postMessage(message, '*');
      window.postMessage(null, '*');
      const other = document.createElement('iframe');
      other.srcdoc = `<script>parent.postMessage(${JSON.stringify(message)}, '*'); parent.postMessage('fim', '*')</script>`;
      const done = new Promise<void>((resolve) => {
        window.addEventListener('message', (e) => { if (e.data === 'fim') resolve(); });
      });
      document.body.append(other);
      await done;
      other.remove();
    });
    await playing(true);
    await expect(resume).toHaveCount(0);

    const box = (await stage(page).locator('iframe').boundingBox())!;
    await frame(page).getByRole('button', { name: 'Mexer' }).click();
    await playing(false);
    await expect(resume).toBeVisible();
    expect((await stage(page).locator('iframe').boundingBox())!).toEqual(box); // o botão não encolhe a cena
    await resume.click();
    await playing(true);
    await expect(resume).toHaveCount(0);
    await page.keyboard.press('Space'); // o teclado voltou ao texto
    await playing(false);

    // Um campo da cena que não avisa também para a leitura e fica com as setas.
    await page.keyboard.press('Space');
    await playing(true);
    await frame(page).getByLabel('Temperatura').click();
    await playing(false);
    const k = await attr(page, 'data-line');
    const before = await frame(page).getByLabel('Temperatura').inputValue();
    await page.keyboard.press('ArrowRight');
    await expect(frame(page).getByLabel('Temperatura')).not.toHaveValue(before);
    expect(await attr(page, 'data-line')).toBe(k);
    await page.keyboard.press('Tab');
    await expect(resume).toBeFocused();
    await page.keyboard.press('Enter');
    await playing(true);
    await page.keyboard.press('Space');
    await playing(false);
  });

  test('a cena fica sem rede e sem a origem do app, no iframe e aberta direto', async ({ page, request }) => {
    const { slug } = await study(request);
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await showScene(page);
    const iframe = stage(page).locator('iframe');
    expect(await iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(await iframe.getAttribute('title')).toBe(SCENE.alt);

    const src = await iframe.evaluate((el) => (el as HTMLIFrameElement).src);
    const probe = async (app: string) => {
      const failed = (run: () => unknown) => Promise.resolve().then(run).then(() => 'passou', () => 'falhou');
      const image = (url: string) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      return {
        origin: self.origin,
        results: await Promise.all([
          failed(() => fetch(`${app}/api/zetels`)),
          failed(() => fetch(`${app}/api/zetels`, { mode: 'no-cors' })),
          failed(() => fetch('https://example.invalid/')),
          failed(() => image(`${app}/icon.svg`)),
          failed(() => document.cookie),
          failed(() => localStorage.length),
          failed(() => { if (parent !== window) return parent.document.title; throw new Error('sem pai'); }),
        ]),
      };
    };
    const isolated = { origin: 'null', results: Array(7).fill('falhou') };
    const app = new URL(page.url()).origin;
    const inside = (await (await iframe.elementHandle())!.contentFrame())!;
    expect(await inside.evaluate(probe, app)).toEqual(isolated);
    await page.goto(src);
    expect(await page.evaluate(probe, app)).toEqual(isolated);
  });

  test('cena que sai do próprio arquivo dá lugar ao texto alternativo', async ({ page, request }) => {
    const { slug } = await study(request);
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await showScene(page);
    const inside = (await (await stage(page).locator('iframe').elementHandle())!.contentFrame())!;
    await inside.evaluate((url) => { location.href = url; }, new URL('/icon.svg', page.url()).href);
    await expect(stage(page).getByRole('status').filter({ hasText: SCENE.alt })).toBeVisible();
    await expect(stage(page).locator('iframe')).toHaveCount(0);
  });

  test('cena não navega para fora do app, nem antes de terminar de carregar', async ({ page, request }) => {
    const outside: string[] = [];
    await page.route('https://example.com/**', (route) => {
      outside.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: 'fora' });
    });
    const { slug } = await study(request, "<script>location.href = 'https://example.com/?dados=1';</script>");
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await clickWord(page, 'laboratórios');
    await expect(stage(page).getByRole('status').filter({ hasText: SCENE.alt })).toBeVisible({ timeout: 10_000 });
    expect(outside).toEqual([]);
    expect((await page.goto('/'))!.headers()['content-security-policy']).toBe("frame-src 'self'");
  });

  test('visual que a tela não acha não reaparece na seção seguinte', async ({ page, request }) => {
    const { slug } = await study(request, scene(), [{ ...SCENE, end: undefined }]);
    await page.route(/\/api\/zetels\/[^/]+\/reader\/[^/]+$/, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.script.cues[0].quote = 'trecho que só o servidor achou';
      await route.fulfill({ response, json: body });
    });
    await openReader(page, slug, 'entalpia.md');
    await expect(page.getByText('1 item do roteiro perdeu o lugar')).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await expect(reader(page)).toHaveAttribute('data-unit', '1');
    await expect(line(page)).toBeVisible();
    await expect(stage(page).locator('iframe')).toHaveCount(0);
  });

  test('cena que não avisa ou não existe e imagem que falha mostram o texto alternativo; a leitura segue', async ({ page, request }) => {
    const { slug } = await study(request, scene(false));
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    const fallback = async (alt: string) => {
      await expect(stage(page).getByRole('status').filter({ hasText: alt })).toBeVisible();
    };
    await clickWord(page, 'laboratórios');
    await expect(stage(page).getByText('Carregando a animação…')).toBeVisible();
    await fallback(SCENE.alt);
    await expect(stage(page).locator('iframe')).toBeHidden();

    await page.route('**/assets/**', (route) => route.fulfill({ status: 404, json: { error: 'x' } }));
    await clickWord(page, 'isobárico,');
    await fallback(IMAGE.alt);
    await expect(stage(page).getByText(IMAGE.credit)).toBeVisible();
    await clickWord(page, 'laboratórios');
    await fallback(SCENE.alt);
    await page.keyboard.press('Space');
    const k = await attr(page, 'data-line');
    await expect(reader(page)).not.toHaveAttribute('data-line', k);
    await expect(reader(page)).toHaveAttribute('data-playing', 'true');
  });

  test('tema e movimento reduzido chegam à cena, também quando mudam com ela aberta', async ({ page, request }) => {
    const { slug } = await study(request);
    await openReader(page, slug, 'entalpia.md'); // já com movimento reduzido
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await showScene(page);
    const log = frame(page).locator('#log');
    const replay = page.getByRole('button', { name: 'Reproduzir' });
    let expected = 'zetel:theme=light\nzetel:pause\n';
    const received = (message: string) => {
      expected += `${message}\n`;
      return expect(log).toHaveText(expected, { useInnerText: true });
    };
    await expect(log).toHaveText(expected, { useInnerText: true });
    await replay.click();
    await received('zetel:play');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await received('zetel:play');
    await expect(replay).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await received('zetel:pause');
    await page.getByRole('button', { name: 'Usar tema escuro' }).click();
    await received('zetel:theme=dark');
  });

  test('sem roteiro, com roteiro inválido e com itens perdidos: o texto abre e o painel explica', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Sem roteiro', { 'entalpia.md': MATERIAL });
    await openReader(page, zetel.slug, 'entalpia.md');
    await expect(stage(page)).toHaveText('Este material ainda não tem roteiro', { timeout: 60_000 });
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(stage(page)).toBeHidden(); // tela estreita: o texto fica com o espaço
    const text = (await page.getByRole('region', { name: 'Texto' }).boundingBox())!;
    const whole = (await reader(page).boundingBox())!;
    expect(text.width).toBe(whole.width);
    expect(text.y + text.height).toBeCloseTo(whole.y + whole.height, 0);
    await page.setViewportSize({ width: 1280, height: 720 });

    await writeVisuals(request, zetel, 'entalpia.md', [{ ...IMAGE, asset: 'imagens/falta.png' }], {});
    await page.reload();
    await expect(page.getByText('O roteiro deste material tem erros; a leitura segue sem ele')).toBeVisible({ timeout: 60_000 });
    await expect(line(page)).toBeVisible();

    await writeVisuals(request, zetel, 'entalpia.md',
      [IMAGE, { ...SCENE, start: { unit: 0, quote: 'trecho que não existe' } }],
      { 'cenas/cena.html': scene(), 'imagens/foto.png': PIXEL });
    await page.reload();
    await expect(page.getByText('1 item do roteiro perdeu o lugar')).toBeVisible({ timeout: 60_000 });
  });

  test('390 px: o visual entra em cima, a linha continua à vista e a palavra não muda com a largura', async ({ page, request }) => {
    const { slug } = await study(request);
    await page.setViewportSize({ width: 390, height: 800 });
    await openReader(page, slug, 'entalpia.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    let shown = 0;
    for (let i = 0; i < 24; i++) {
      const region = (await page.getByRole('region', { name: 'Texto' }).boundingBox())!;
      const box = (await line(page).boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(region.y);
      expect(box.y + box.height).toBeLessThanOrEqual(region.y + region.height);
      if (await stage(page).isVisible()) {
        shown++;
        const visual = (await stage(page).boundingBox())!;
        expect(visual.y + visual.height).toBeLessThanOrEqual(region.y + 1);
      }
      await page.keyboard.press('ArrowDown');
      await expect(reader(page)).toHaveAttribute('data-line', String(i + 1));
    }
    expect(shown).toBeGreaterThan(5);

    await clickWord(page, 'laboratórios');
    const word = await attr(page, 'data-word');
    const index = await wordInLine(page);
    const lines = await attr(page, 'data-lines');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(reader(page)).not.toHaveAttribute('data-lines', lines);
    expect(await attr(page, 'data-word')).toBe(word);
    expect(await line(page).getAttribute('data-text')).toContain((await screenWords(page))[index].text);
    await expect(line(page)).toBeInViewport();
  });

  test('PDF: a cena atravessa a página sem recarregar e sai na linha certa', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Visual PDF', {
      'livro.pdf': buildFixturePdf({ pages: [PDF_LINES, ['Segunda pagina comeca.', 'A cena termina aqui.', 'Sem visual agora.']] }),
    });
    await writeVisuals(request, zetel, 'livro.pdf',
      [{ ...SCENE, start: { unit: 0, quote: 'trocado iguala a variacao' }, end: { unit: 1, quote: 'cena termina aqui' } }],
      { 'cenas/cena.html': scene() });
    let loads = 0;
    page.on('request', (req) => { if (req.url().includes('/assets/')) loads++; });
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(line(page)).toHaveAttribute('data-text', PDF_LINES[0], { timeout: 60_000 });
    const texts = [...PDF_LINES, 'Segunda pagina comeca.', 'A cena termina aqui.', 'Sem visual agora.'];
    for (const [i, text] of texts.entries()) {
      await expect(line(page)).toHaveAttribute('data-text', text);
      expect(await stage(page).getAttribute('data-visual')).toBe(i >= 4 && i <= 7 ? 'cena' : null);
      if (i < texts.length - 1) await page.keyboard.press('ArrowDown');
    }
    expect(loads).toBe(1);
  });
});

test.describe('interrupções', () => {
  // Uma linha por parágrafo na largura do teste.
  const SHORT = `# Calor e trabalho

O calor flui do corpo quente para o frio.

A pressão constante define o isobárico.

A entalpia soma energia e trabalho.

O volume varia com a pressão parada.

A temperatura mede a agitação.

## Fechamento

Esta seção encerra o material.
`;
  const concept = (id: string, name: string, definitions: object[] = [{ origin: 'ia', short: `Definição de ${name}.` }]) =>
    ({ id, name, aliases: [], definitions });
  const CONCEPTS = [
    concept('calor', 'Calor', [
      { origin: 'ia', short: 'Energia em trânsito por diferença de temperatura.', long: 'Explicação longa do calor. '.repeat(60) },
      { origin: 'fonte', short: 'O calor flui do corpo quente para o frio.', at: { unit: 0, quote: 'do corpo quente para o frio' } },
    ]),
    concept('isobarico', 'Isobárico'), concept('pressao', 'Pressão'), concept('entalpia', 'Entalpia'), concept('fim', 'Encerramento'),
  ];
  const question = (id: string, concept: string, unit: number, quote: string, extra = {}) => ({
    id, type: 'question', concept, at: { unit, quote }, level: 'normal', prompt: `Pergunta ${id}?`,
    expected: [`ESPERADO ${id}`], reference_answer: `Referência ${id}.`, ...extra,
  });
  const Q1 = question('q1', 'calor', 0, 'quente para o frio', { level: 'essencial', prompt: 'Para onde vai o calor?', retry_prompt: 'O que faz o calor parar de fluir?' });
  const D1 = { id: 'd1', type: 'definition', concept: 'isobarico', at: { unit: 0, quote: 'define o isobárico' }, level: 'normal' };
  const Q2 = question('q2', 'pressao', 0, 'define o isobárico');
  const Q3 = question('q3', 'entalpia', 0, 'energia e trabalho', { level: 'extra' });
  const Q4 = question('q4', 'fim', 1, 'encerra o material');
  const ALL = [Q1, D1, Q2, Q3, Q4];

  type CueDraft = { at: Place; [key: string]: unknown };
  const writeCues = (request: APIRequestContext, zetel: { id: string; slug: string }, filename: string, cues: CueDraft[]) =>
    writeScript(request, zetel, filename, (anchor) => ({
      concepts: CONCEPTS.map((c) => ({ ...c, definitions: c.definitions.map((d) => ('at' in d ? { ...d, at: anchor(d.at as Place) } : d)) })),
      cues: cues.map((cue) => ({ ...cue, at: anchor(cue.at) })),
    }));
  async function study(page: Page, request: APIRequestContext, cues: CueDraft[] = ALL) {
    const zetel = await createZetel(request, 'Interrupções', { 'calor.md': SHORT });
    await writeCues(request, zetel, 'calor.md', cues);
    await openReader(page, zetel.slug, 'calor.md');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    const pace = page.getByLabel('Ritmo em palavras por minuto');
    await pace.fill('350');
    await pace.blur();
    return zetel;
  }
  /** Linhas gravadas no servidor. */
  async function rows(page: Page, request: APIRequestContext, zetel: { id: string }) {
    const fileId = new URL(page.url()).searchParams.get('file')!;
    const { answers } = await (await request.get(`/api/zetels/${zetel.id}/reader/${fileId}`)).json();
    return (answers as { cueId: string; attempt: number; result: string }[]).map((a) => `${a.cueId}:${a.attempt}:${a.result}`);
  }
  const dialog = (page: Page, name: string | RegExp = /./) => page.getByRole('dialog', { name });
  const field = (page: Page) => dialog(page).getByRole('textbox');
  const button = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true });
  const resume = (page: Page) => page.getByRole('button', { name: 'Continuar leitura' });
  const marker = (page: Page, name: string | RegExp) => page.getByTestId('reader-text').locator('..').getByRole('button', { name });
  const playing = (page: Page, value: boolean) => expect(reader(page)).toHaveAttribute('data-playing', String(value));
  const at = (page: Page, k: number) => expect(reader(page)).toHaveAttribute('data-line', String(k));
  const answers = '**/api/zetels/*/reader/*/answers';

  test('a leitura chega ao trecho, para e pergunta; responder mostra comentário e definição; Continuar retoma', async ({ page, request }) => {
    test.setTimeout(120_000);
    const zetel = await study(page, request, [Q1]);
    await expect(marker(page, 'Pergunta 1: não vista')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(dialog(page, 'Pergunta')).toBeVisible();
    await playing(page, false);
    await at(page, 1); // a faixa fica no trecho perguntado
    await expect(field(page)).toBeFocused();
    for (const hidden of ['Referência q1.', 'ESPERADO', 'Energia em trânsito']) await expect(dialog(page)).not.toContainText(hidden);

    await page.keyboard.type('h f vai do quente ');
    await page.keyboard.press('ArrowDown');
    await expect(field(page)).toHaveValue('h f vai do quente ');
    await expect(page.getByRole('toolbar')).toBeInViewport({ ratio: 1 });
    await at(page, 1);
    await page.keyboard.press('Enter');
    const status = dialog(page).getByRole('status');
    await expect(status).toContainText('Acertou');
    await expect(status).toContainText('ideia central');
    await expect(dialog(page)).toContainText('Referência q1.');
    await expect(dialog(page)).toContainText('Calor e trabalho'); // de onde veio a definição
    await expect(button(page, 'Da fonte')).toHaveAttribute('aria-pressed', 'true');
    await expect(button(page, 'Continuar')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Texto' })).toBeFocused();
    await expect(line(page)).toHaveAttribute('data-text', 'Fechamento'); // retomou até a seção seguinte
    expect(await rows(page, request, zetel)).toEqual(['q1:1:acertou']);

    await page.reload();
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageUp');
    await at(page, 0);
    for (let k = 1; k <= 3; k++) {
      await page.keyboard.press('ArrowDown');
      await at(page, k);
    }
    await expect(dialog(page)).toHaveCount(0);
    // Reabrir mostra o resultado e não grava de novo.
    await marker(page, 'Pergunta 1: respondida, Acertou').click();
    await expect(dialog(page).getByRole('status')).toContainText('Acertou');
    await expect(dialog(page)).toContainText('Referência q1.');
    await expect(dialog(page)).toContainText('h f vai do quente');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await at(page, 3); // o clique no marcador não move a leitura
    expect(await rows(page, request, zetel)).toEqual(['q1:1:acertou']);
  });

  test('Esc é Pular e confirma o descarte; a pulada aceita resposta pelo marcador; trocar o resultado persiste', async ({ page, request }) => {
    test.setTimeout(120_000);
    const zetel = await study(page, request, [Q1]);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('quase');
    await page.keyboard.press('Escape');
    const confirm = page.getByRole('alertdialog', { name: 'Descartar sua resposta?' });
    await expect(confirm.getByRole('button', { name: 'Voltar à resposta' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('quase');
    await button(page, 'Pular').click();
    await confirm.getByRole('button', { name: 'Descartar' }).click();
    await expect(dialog(page)).toHaveCount(0);
    await playing(page, false);
    await expect(resume(page)).toBeFocused();
    await at(page, 1);
    await expect(marker(page, 'Pergunta 1: pulada')).toBeVisible();

    await marker(page, 'Pergunta 1: pulada').click();
    await expect(field(page)).toHaveValue('');
    await field(page).fill('do quente para o frio');
    await button(page, 'Responder').click();
    await expect(dialog(page).getByRole('status')).toContainText('Acertou');
    await button(page, 'Em parte').click();
    await expect(dialog(page).getByRole('status')).toContainText('Em parte');
    await expect(button(page, 'Acertei')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(resume(page)).toBeFocused();
    await page.keyboard.press('Space');
    await playing(page, true);
    await expect(resume(page)).toHaveCount(0);
    expect(await rows(page, request, zetel)).toEqual(['q1:1:pulou', 'q1:1:acertou', 'q1:1:parcial']);
    await page.reload();
    await expect(marker(page, 'Pergunta 1: respondida, Em parte')).toBeVisible({ timeout: 60_000 });
  });

  test('saltar por cima não abre nada; ↑ também não; a mesma linha não pergunta duas vezes', async ({ page, request }) => {
    const zetel = await study(page, request, [Q1, D1, Q2]);
    await page.mouse.click(...await point(page, 'temperatura'));
    await at(page, 5);
    for (let k = 4; k >= 0; k--) {
      await page.keyboard.press('ArrowUp');
      await at(page, k);
    }
    await page.mouse.click(...await point(page, 'flui')); // vizinha: anda como a seta, mas é clique
    await at(page, 1);
    await page.mouse.click(...await point(page, 'constante'));
    await at(page, 2);
    await expect(dialog(page)).toHaveCount(0);
    await expect(marker(page, /não vista/)).toHaveCount(3);
    expect(await rows(page, request, zetel)).toEqual([]);

    // ↓ rápido: a primeira abre e as outras teclas não passam por ela.
    await page.keyboard.press('ArrowUp');
    await at(page, 1);
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    await expect(dialog(page)).toContainText('Para onde vai o calor?');
    await at(page, 1);

    // O registro nunca chega ao servidor: ainda assim não reabre nesta visita.
    await page.route(answers, (route) => route.abort());
    await page.keyboard.press('Escape');
    await expect(resume(page)).toBeFocused();
    await expect(page.getByText('Não consegui guardar que você pulou')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await at(page, 0);
    await page.keyboard.press('ArrowDown');
    await at(page, 1);
    await page.keyboard.press('ArrowDown');
    await at(page, 2);
    await expect(dialog(page)).toHaveCount(0);
  });

  test('duas na mesma linha abrem em sequência; a frequência filtra; definição alterna e abre a longa', async ({ page, request }) => {
    const zetel = await study(page, request, [{ ...D1, concept: 'calor' }, Q2, Q3]);
    await page.getByLabel('Interrupções').selectOption('menos');
    await expect(marker(page, /./)).toHaveCount(0);
    for (let k = 1; k <= 3; k++) {
      await page.keyboard.press('ArrowDown');
      await at(page, k);
    }
    await page.getByLabel('Interrupções').selectOption('mais');
    await expect(marker(page, /./)).toHaveCount(3);
    await page.keyboard.press('ArrowUp');
    await at(page, 2);
    await page.getByRole('region', { name: 'Texto' }).focus();
    await page.keyboard.press('ArrowDown');

    await expect(dialog(page, 'Definição')).toContainText('O calor flui do corpo quente para o frio.');
    await expect(dialog(page)).toContainText('Calor e trabalho');
    await expect(button(page, 'Ver definição longa')).toHaveCount(0);
    await button(page, 'Da IA').click();
    await expect(dialog(page)).toContainText('Energia em trânsito');
    await button(page, 'Ver definição longa').click();
    await expect(dialog(page)).toContainText('Explicação longa do calor.');
    await button(page, 'Continuar').click();
    await expect(dialog(page, 'Pergunta')).toContainText('Pergunta q2?');
    await playing(page, false); // só retoma depois da última
    await expect(field(page)).toBeFocused();
    await button(page, 'Não sei').click();
    await expect(dialog(page).getByRole('status')).toContainText('Não sei');
    await expect(dialog(page)).toContainText('Referência q2.');
    await button(page, 'Continuar').click();
    await expect(dialog(page)).toContainText('Pergunta q3?'); // o relógio leu a linha seguinte
    await at(page, 3);
    await expect.poll(() => rows(page, request, zetel)).toEqual(['d1:1:visto', 'q2:1:nao_sei']);
  });

  test('errou volta uma vez, com a segunda pergunta, depois de duas outras', async ({ page, request }) => {
    test.setTimeout(120_000);
    const zetel = await study(page, request);
    await page.keyboard.press('Space');
    await field(page).fill('não faço ideia do caminho');
    await button(page, 'Responder').click();
    await expect(dialog(page).getByRole('status')).toContainText('Errou');
    await button(page, 'Continuar').click();
    await expect(dialog(page, 'Definição')).toBeVisible();
    await button(page, 'Continuar').click();
    await expect(dialog(page)).toContainText('Pergunta q2?');
    await field(page).fill('força por área');
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('status')).toContainText('Acertou');
    await button(page, 'Continuar').click();
    await expect(dialog(page, 'De volta a esta ideia')).toContainText('O que faz o calor parar de fluir?');
    await at(page, 3);
    await field(page).fill('não faço ideia');
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('status')).toContainText('Errou');
    await button(page, 'Continuar').click();
    await expect(dialog(page)).toContainText('Pergunta q4?'); // fim: a de antes não insiste
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(resume(page)).toHaveCount(0); // não há mais o que ler
    await expect.poll(() => rows(page, request, zetel)).toEqual(['q1:1:errou', 'd1:1:visto', 'q2:1:acertou', 'q1:2:errou', 'q4:1:pulou']);
  });

  test('no fim do material volta tudo o que ficou em aberto, uma vez cada', async ({ page, request }) => {
    test.setTimeout(120_000);
    const zetel = await study(page, request, [Q1, Q4]);
    await page.keyboard.press('Space');
    await button(page, 'Não sei').click();
    await button(page, 'Continuar').click();
    await expect(dialog(page)).toContainText('Pergunta q4?');
    await button(page, 'Não sei').click();
    await button(page, 'Continuar').click();
    await expect(dialog(page)).toContainText('O que faz o calor parar de fluir?');
    // Pular a volta também a encerra, mesmo antes de o servidor confirmar.
    await page.route(answers, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.keyboard.press('Escape');
    await expect(dialog(page, 'De volta a esta ideia')).toContainText('Pergunta q4?');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect.poll(() => rows(page, request, zetel)).toEqual(['q1:1:nao_sei', 'q4:1:nao_sei', 'q1:2:pulou', 'q4:2:pulou']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(dialog(page)).toHaveCount(0);
    await playing(page, false);
    // O marcador mostra o resultado que ele anuncia, e não a volta pulada.
    await page.unroute(answers);
    await page.getByRole('button', { name: /respondida, Não sei/ }).first().click();
    await expect(dialog(page).getByRole('status')).toContainText('Não sei');
    await expect(dialog(page)).toContainText('Referência q4.');
  });

  test('texto começado: recarregar traz de volta, e "Não sei" não o descarta', async ({ page, request }) => {
    await study(page, request, [Q1]);
    await page.keyboard.press('Space');
    await field(page).fill('uma ideia pela metade');
    await expect(button(page, 'Não sei')).toBeDisabled();
    await page.reload();
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: /^Pergunta/ }).first().click();
    await expect(field(page)).toHaveValue('uma ideia pela metade');
    await field(page).fill('');
    await expect(button(page, 'Não sei')).toBeEnabled();
  });

  test('falhas: a resposta digitada fica, dá para tentar de novo e a autoavaliação grava', async ({ page, request }) => {
    test.setTimeout(120_000);
    const zetel = await study(page, request, [Q1, Q2]);
    await page.keyboard.press('Space');
    await field(page).fill('do quente para o frio');
    await page.route(answers, (route) => route.abort());
    await button(page, 'Responder').click();
    await expect(dialog(page).getByRole('alert')).toContainText('Sem conexão');
    await expect(field(page)).toHaveValue('do quente para o frio');
    await page.unroute(answers);
    await page.route(answers, (route) => route.fulfill({ status: 500, body: 'quebrou' }));
    await button(page, 'Tentar de novo').click();
    await expect(dialog(page).getByRole('alert')).toContainText('Não consegui guardar');
    await page.unroute(answers);
    await page.route(answers, (route) => route.fulfill({ status: 409, json: { error: 'A primeira tentativa ainda não foi respondida.' } }));
    await button(page, 'Tentar de novo').click();
    await expect(dialog(page).getByRole('alert')).toContainText('A primeira tentativa');
    await expect(field(page)).toHaveValue('do quente para o frio');

    // A IA falhou: referência à vista e o Igor decide.
    await page.unroute(answers);
    await page.route(answers, (route) => route.fulfill({ json: { answer: null, reference: 'Referência q1.' } }), { times: 1 });
    await button(page, 'Tentar de novo').click();
    await expect(dialog(page).getByRole('status')).toContainText('Não consegui avaliar agora');
    await expect(dialog(page)).toContainText('Referência q1.');
    await expect(dialog(page)).toContainText('do quente para o frio');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await button(page, 'Em parte').click();
    await expect(dialog(page).getByRole('status')).toContainText('Em parte');
    expect(await rows(page, request, zetel)).toEqual(['q1:1:parcial']);
    await button(page, 'Continuar').click();

    // Fechada durante a avaliação: a resposta atrasada não mexe na tela, e o texto volta pelo marcador.
    await expect(dialog(page)).toContainText('Pergunta q2?');
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(answers, async (route) => {
      await held;
      await route.fulfill({ json: { answer: null, reference: 'Referência q2.' } });
    }, { times: 1 });
    await field(page).fill('força por área');
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('status')).toContainText('Lendo sua resposta');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await marker(page, /Pergunta 1/).click();
    await expect(dialog(page)).toContainText('Para onde vai o calor?');
    release();
    await expect(page.getByText('Não consegui avaliar sua resposta')).toBeAttached();
    await expect(dialog(page)).toContainText('Para onde vai o calor?');
    await expect(dialog(page)).not.toContainText('Referência q2.');
    await page.keyboard.press('Escape');
    await marker(page, 'Pergunta 2: não vista').click();
    await expect(field(page)).toHaveValue('força por área');

    // O item saiu do roteiro enquanto a janela estava aberta.
    await writeCues(request, zetel, 'calor.md', [Q1]);
    await button(page, 'Responder').click();
    await expect(dialog(page).getByRole('alert')).toContainText('saiu do roteiro');
    await expect(field(page)).toHaveValue('força por área');
    await expect(marker(page, /Pergunta 2/)).toHaveCount(0);
  });

  test('com a janela aberta, nenhuma tecla ou botão de fora move a leitura; o trecho continua à vista', async ({ page, request }) => {
    test.setTimeout(120_000);
    await study(page, request, [{ ...Q1, prompt: `Para onde vai o calor? ${'Considere também o caso em que os dois corpos se tocam. '.repeat(12)}` }]);
    await page.keyboard.press('Space');
    await expect(field(page)).toBeFocused();
    for (const name of ['Ler', 'Próxima linha', 'Próxima seção']) {
      await expect(page.getByRole('toolbar').getByRole('button', { name, exact: true })).toBeDisabled();
    }
    await page.getByLabel('Aumentar texto').focus();
    for (const key of ['Space', 'ArrowDown', 'PageDown', 'h']) {
      if (key !== 'Space') await page.keyboard.press(key);
      else await page.getByRole('region', { name: 'Texto' }).press(key);
    }
    await page.mouse.click(...await point(page, 'flui'));
    await at(page, 1);
    await playing(page, false);
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    await expect(page.getByRole('toolbar')).toBeInViewport();

    for (const [width, height] of [[1440, 900], [390, 800], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(async () => {
        const main = (await page.getByRole('region', { name: 'Texto' }).boundingBox())!;
        const box = (await dialog(page).boundingBox())!;
        const passage = (await line(page).boundingBox())!;
        return box.x >= main.x && box.x + box.width <= main.x + main.width + 1 && box.y + box.height <= main.y + main.height + 1
          && passage.y >= main.y && passage.y + passage.height <= box.y + 1;
      }, { message: `${width}x${height}` }).toBe(true);
      await expect(button(page, 'Responder')).toBeInViewport({ ratio: 1 });
      await field(page).scrollIntoViewIfNeeded();
      await expect(field(page)).toBeInViewport();
    }
    // Teclado de toque: a área visível encolhe, e a página não.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => 340 });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => {
      const box = (await button(page, 'Responder').boundingBox())!;
      return box.y + box.height;
    }).toBeLessThanOrEqual(340);
    await expect(button(page, 'Pular')).toBeInViewport({ ratio: 1 });
  });

  test('PDF: a última linha da página pergunta antes de virar; Continuar vira', async ({ page, request }) => {
    const zetel = await createZetel(request, 'Interrupções PDF', {
      'livro.pdf': buildFixturePdf({ pages: [['O calor flui do corpo quente', 'para o corpo frio.'], ['Segunda pagina comeca.', 'Fim do livro.']] }),
    });
    await writeScript(request, zetel, 'livro.pdf', (anchor) => ({
      concepts: [concept('calor', 'Calor', [{ origin: 'fonte', short: 'para o corpo frio', at: anchor({ unit: 0, quote: 'para o corpo frio' }) }])],
      cues: [{ ...Q1, at: anchor({ unit: 0, quote: 'quente para o corpo frio' }) }],
    }));
    await openReader(page, zetel.slug, 'livro.pdf');
    await expect(line(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('ArrowDown');
    await at(page, 1);
    await page.keyboard.press('ArrowDown');
    await expect(dialog(page)).toBeVisible();
    await expect(reader(page)).toHaveAttribute('data-unit', '0');
    await button(page, 'Não sei').click();
    await expect(dialog(page)).toContainText('Página 1');
    await button(page, 'Continuar').click();
    await expect(line(page)).toHaveAttribute('data-text', 'Segunda pagina comeca.');
    // Sem mais interrupções, a pendente volta no fim.
    await expect(dialog(page, 'De volta a esta ideia')).toBeVisible();
    await expect(line(page)).toHaveAttribute('data-text', 'Fim do livro.');
  });

  /** Meio de uma palavra única do texto, já à vista. */
  async function point(page: Page, text: string): Promise<[number, number]> {
    const word = (await screenWords(page)).find((w) => w.text === text)!;
    return [word.left + 5, (word.top + word.bottom) / 2];
  }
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
