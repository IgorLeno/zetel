import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addFile, listPages, processPdfFiles, processZetel } from '@/lib/ingestao-service';
import { loadReaderSource } from '@/lib/reader-source';
import { renderZetel } from '@/lib/render-service';
import { PNG } from '@/tests/helpers/channel-fixture';
import { buildFixturePdf, threePagePdf } from '@/tests/helpers/pdf-fixture';
import { cleanupTempEnv, makeTempEnv, seedZetelWithFile, type TempEnv } from '@/tests/helpers/temp-env';

const settings = vi.hoisted(() => new Map<string, string>());

vi.mock('@/lib/settings', () => ({
  getSetting: vi.fn((key: string) => settings.get(key) ?? null),
  setSetting: vi.fn((key: string, value: string) => settings.set(key, value)),
  deleteSetting: vi.fn((key: string) => settings.delete(key)),
}));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const THREE = '# Um\n\nTexto um.\n\n# Dois\n\nTexto dois.\n\n# Três\n\nTexto três.\n';

describe('loadReaderSource', () => {
  let env: TempEnv;

  beforeEach(() => {
    settings.clear();
    env = makeTempEnv();
  });
  afterEach(() => cleanupTempEnv(env));

  const load = (zetelId: string, fileId: string) => loadReaderSource(env.db, env.vaultPath, zetelId, fileId);
  const units = async (zetelId: string, fileId: string) => {
    const result = await load(zetelId, fileId);
    if (!result || !('source' in result)) throw new Error(`sem fonte: ${JSON.stringify(result)}`);
    return result.source.units;
  };
  const arquivo = (slug: string, name: string) => join(env.vaultPath, 'zetels', slug, 'arquivos', name);
  const add = (zetelId: string, name: string, data: string | Buffer) => {
    const path = join(env.vaultPath, name);
    writeFileSync(path, data);
    return addFile(env.db, env.vaultPath, zetelId, path).id;
  };
  /** HTML de uma única fonte Markdown já processada. */
  const htmlOf = async (content: string) => {
    const { zetelId, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content });
    processZetel(env.db, env.vaultPath, zetelId);
    return (await units(zetelId, fileId)).map((u) => u.html).join('\n');
  };

  it('devolve as seções do Markdown com os anchors e textos do banco', async () => {
    const { zetelId, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: THREE });
    processZetel(env.db, env.vaultPath, zetelId);

    const result = await units(zetelId, fileId);
    const pages = listPages(env.db, zetelId);
    expect(result).toHaveLength(3);
    expect(result.map((u) => u.unit)).toEqual(pages.map((p) => p.anchor));
    expect(result.map((u) => u.contentText)).toEqual(pages.map((p) => p.contentText));
    expect(result.map((u) => [u.label, u.pageIndex, u.pageNumber])).toEqual([
      ['Um', 0, null],
      ['Dois', 1, null],
      ['Três', 2, null],
    ]);
    expect(result[1]!.html).toContain('<p>Texto dois.</p>');
  });

  it('não cria cartões de H2', async () => {
    expect(await htmlOf('## Definição\n\nTexto.\n')).not.toContain('section-card');
  });

  it('segundo arquivo: só as unidades dele, com os anchors do banco', async () => {
    const { zetelId } = seedZetelWithFile(env.db, env.vaultPath, { content: 'Sem título.\n\n# Um\n\nTexto.\n' });
    // Sem heading: o anchor depende do índice global (`pagina-2`).
    const second = add(zetelId, 'dois.md', 'Abertura.\n\n# Um\n\nOutro texto.\n');
    processZetel(env.db, env.vaultPath, zetelId);

    const result = await units(zetelId, second);
    const pages = listPages(env.db, zetelId).slice(2);
    expect(result.map((u) => u.unit)).toEqual(['pagina-2', 'dois--um']);
    expect(result.map((u) => u.unit)).toEqual(pages.map((p) => p.anchor));
    expect(result.map((u) => u.pageIndex)).toEqual([2, 3]);
  });

  it('arquivo ainda não processado ou alterado no disco: needs_processing', async () => {
    const { zetelId, slug, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: THREE });
    expect(await load(zetelId, fileId)).toEqual({ failure: 'needs_processing' });

    processZetel(env.db, env.vaultPath, zetelId);
    writeFileSync(arquivo(slug, 'doc.md'), THREE.replace('Texto dois', 'Texto novo'));
    expect(await load(zetelId, fileId)).toEqual({ failure: 'needs_processing' });
  });

  it('alteração que não muda o texto das páginas também exige processar', async () => {
    const { zetelId, slug, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: '# A\n\n[x](https://a.example)\n' });
    processZetel(env.db, env.vaultPath, zetelId);
    writeFileSync(arquivo(slug, 'doc.md'), '# A\n\n[x](https://b.example)\n');
    expect(await load(zetelId, fileId)).toEqual({ failure: 'needs_processing' });
  });

  it('ordem das fontes diferente da processada: needs_processing', async () => {
    const { zetelId } = seedZetelWithFile(env.db, env.vaultPath, { content: THREE });
    const second = add(zetelId, 'dois.md', 'Sem título.\n');
    processZetel(env.db, env.vaultPath, zetelId);
    env.db.prepare('UPDATE zetel_files SET order_index = -1 WHERE id = ?').run(second);
    expect(await load(zetelId, second)).toEqual({ failure: 'needs_processing' });
  });

  it('arquivo ausente, ou symlink para fora de arquivos/: missing_file', async () => {
    const { zetelId, slug, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: THREE });
    processZetel(env.db, env.vaultPath, zetelId);
    rmSync(arquivo(slug, 'doc.md'));
    expect(await load(zetelId, fileId)).toEqual({ failure: 'missing_file' });

    const outside = join(env.vaultPath, 'fora.md');
    writeFileSync(outside, THREE);
    symlinkSync(outside, arquivo(slug, 'doc.md'));
    expect(await load(zetelId, fileId)).toEqual({ failure: 'missing_file' });
  });

  it('Markdown vazio: no_text', async () => {
    const { zetelId, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: '\n' });
    processZetel(env.db, env.vaultPath, zetelId);
    expect(await load(zetelId, fileId)).toEqual({ failure: 'no_text' });
  });

  it('null para arquivo de outro Zetel, inexistente ou na lixeira', async () => {
    const a = seedZetelWithFile(env.db, env.vaultPath, { displayName: 'A' });
    const b = seedZetelWithFile(env.db, env.vaultPath, { displayName: 'B' });
    processZetel(env.db, env.vaultPath, a.zetelId);
    expect(await load(b.zetelId, a.fileId)).toBeNull();
    expect(await load(a.zetelId, 'nao-existe')).toBeNull();
    env.db.prepare('UPDATE zetels SET trashed_at = ? WHERE id = ?').run(new Date().toISOString(), a.zetelId);
    expect(await load(a.zetelId, a.fileId)).toBeNull();
  });

  describe('PDF', () => {
    const seedPdf = async (data: Buffer) => {
      const { zetelId, slug } = seedZetelWithFile(env.db, env.vaultPath);
      const fileId = add(zetelId, 'livro.pdf', data);
      await processPdfFiles(env.db, env.vaultPath, zetelId);
      return { zetelId, slug, fileId };
    };

    it('uma unidade por página, inclusive a página em branco do meio', async () => {
      const { zetelId, fileId } = await seedPdf(threePagePdf());
      const result = await units(zetelId, fileId);
      expect(result.map((u) => [u.unit, u.pageNumber, u.pageIndex])).toEqual([
        ['p1', 1, null],
        ['p2', 2, null],
        ['p3', 3, null],
      ]);
      expect(result[1]!.contentText).toContain('entalpia');
      expect(result[0]).not.toHaveProperty('html');

      const blank = await seedPdf(buildFixturePdf({ pages: [['Um'], [], ['Tres']] }));
      expect((await units(blank.zetelId, blank.fileId)).map((u) => u.unit)).toEqual(['p1', 'p2', 'p3']);
    });

    it('Zetel com Markdown e PDF: cada arquivo abre as próprias unidades', async () => {
      const { zetelId, fileId: first } = seedZetelWithFile(env.db, env.vaultPath, { content: THREE });
      const pdf = add(zetelId, 'livro.pdf', threePagePdf());
      const last = add(zetelId, 'fim.md', '# Fim\n\nTexto final.\n');
      processZetel(env.db, env.vaultPath, zetelId);
      await processPdfFiles(env.db, env.vaultPath, zetelId);

      const anchors = listPages(env.db, zetelId).map((p) => p.anchor);
      expect(anchors).toHaveLength(4);
      expect((await units(zetelId, first)).map((u) => u.unit)).toEqual(anchors.slice(0, 3));
      expect((await units(zetelId, pdf)).map((u) => u.unit)).toEqual(['p1', 'p2', 'p3']);
      expect((await units(zetelId, last)).map((u) => [u.unit, u.pageIndex])).toEqual([[anchors[3], 3]]);
    });

    it('sem texto: no_text; não processado, alterado ou com falha: needs_processing', async () => {
      const scanned = await seedPdf(buildFixturePdf({ pages: [[]] }));
      expect(await load(scanned.zetelId, scanned.fileId)).toEqual({ failure: 'no_text' });

      const pending = add(scanned.zetelId, 'novo.pdf', threePagePdf());
      expect(await load(scanned.zetelId, pending)).toEqual({ failure: 'needs_processing' });

      const changed = await seedPdf(threePagePdf());
      writeFileSync(arquivo(changed.slug, 'livro.pdf'), buildFixturePdf({ pages: [['Outro']] }));
      expect(await load(changed.zetelId, changed.fileId)).toEqual({ failure: 'needs_processing' });

      const broken = await seedPdf(Buffer.from('%PDF-1.4\nlixo'));
      expect(await load(broken.zetelId, broken.fileId)).toEqual({ failure: 'needs_processing' });
    });
  });

  it('conteúdo hostil não vira HTML ativo', async () => {
    const html = await htmlOf(
      [
        '# Hostil',
        '<script>alert(1)</script>',
        'a <script>alert(2)</script> <img src=x onerror=alert(3)> <b onclick="alert(4)">b</b>',
        '<img src="x" onerror="alert(5)">',
        '[x](javascript:alert(1)) [y](JaVaScRiPt:alert(1)) [z][ref] <javascript:alert(1)>',
        '[ref]: javascript:alert(1)',
        '![d](data:image/svg+xml;base64,AAAA) ![r](//evil.example/x.png) ![p](constructor)',
        '<iframe src="https://evil.example"></iframe>',
        '<style>body{display:none}</style>',
        '$\\includegraphics{https://evil.example/x.png}$',
        'Fim visível.',
      ].join('\n\n'),
    );
    expect(html).toContain('Fim visível.');
    expect(html).not.toMatch(/<(script|iframe|img|style|object|embed|form|svg)\b/i);
    expect(html).not.toMatch(/<[^>]*\son\w+\s*=/i);
    expect(html).not.toMatch(/(href|src)="?\s*(javascript|data):/i);
    for (const banned of ['<script', 'onerror', '<iframe']) expect(html).not.toContain(banned);
  });

  it('link javascript: perde o destino', async () => {
    expect(await htmlOf('# A\n\n[x](javascript:alert(1))\n')).not.toContain('javascript:');
  });

  it('imagem externa vira aviso', async () => {
    const html = await htmlOf('# A\n\n![x](https://evil.example/x.png)\n');
    expect(html).toContain('imagem externa bloqueada');
    expect(html).not.toContain('evil.example');
  });

  it('imagem local aponta para a rota do leitor; o Documento Técnico não muda', async () => {
    const { zetelId, slug, fileId } = seedZetelWithFile(env.db, env.vaultPath, {
      content: '# A\n\n![f](fig.png)\n\n![g](a#b.png)\n',
    });
    writeFileSync(arquivo(slug, 'fig.png'), PNG);
    writeFileSync(arquivo(slug, 'a#b.png'), PNG);
    processZetel(env.db, env.vaultPath, zetelId);

    const html = (await units(zetelId, fileId))[0]!.html!;
    expect(html).toContain(`src="/api/zetels/${zetelId}/reader/${fileId}/images/fig.png"`);
    expect(html).toContain(`/images/a%23b.png"`);

    const { outputPath } = await renderZetel(env.db, env.vaultPath, zetelId);
    const doc = readFileSync(outputPath, 'utf8');
    expect(doc).toContain('src="../images/fig.png"');
    expect(doc).toContain('src="../images/a%23b.png"');
  });

  it.each([
    ['espaço', 'minha foto.png', '<minha foto.png>'],
    ['espaço já codificado', 'minha foto.png', 'minha%20foto.png'],
    ['acento', 'gráfico.png', 'gráfico.png'],
    ['acento já codificado', 'gráfico.png', 'gr%C3%A1fico.png'],
    ['porcentagem literal', '100% ok.png', '<100% ok.png>'],
    ['nome comum', 'foto.png', 'foto.png'],
  ])('imagem local com %s aparece no leitor e no Documento Técnico', async (_caso, name, url) => {
    const { zetelId, slug, fileId } = seedZetelWithFile(env.db, env.vaultPath, { content: `# Um\n\n![x](${url})\n` });
    writeFileSync(arquivo(slug, name), PNG);
    processZetel(env.db, env.vaultPath, zetelId);

    const encoded = encodeURIComponent(name);
    const html = (await units(zetelId, fileId))[0]!.html;
    expect(html).toContain(`src="/api/zetels/${zetelId}/reader/${fileId}/images/${encoded}"`);
    const { outputPath } = await renderZetel(env.db, env.vaultPath, zetelId);
    expect(readFileSync(outputPath, 'utf8')).toContain(`src="../images/${encoded}"`);
  });
});
