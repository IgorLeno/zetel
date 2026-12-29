'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ZetelFile } from '@/types/zetel-file';
import { formatRelative } from '@/lib/relative-time';
import { formatBytes } from '@/lib/format-utils';
import { ChatGptShareImport } from './ChatGptShareImport';
import { WebSourcesDialog } from './WebSourcesDialog';

const MAX_LINKS = 5;

type ImportResult = { status: 'ok'; file: ZetelFile } | { status: 'error'; message: string };

/** Site e href de "abrir original", só para http(s) — o servidor já validou, isto é defesa extra. */
function sourceLink(sourceUrl: string | null): { site: string; href: string } | null {
  if (!sourceUrl) return null;
  try {
    const url = new URL(sourceUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return { site: url.hostname.replace(/^www\./, ''), href: url.href };
  } catch {
    return null;
  }
}

export function ArquivosPanel({ zetelId, onboarding = false }: { zetelId: string; onboarding?: boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<ZetelFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processMsg, setProcessMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importingReports, setImportingReports] = useState(false);
  const [syncingChannel, setSyncingChannel] = useState(false);
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const dragIndex = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/files`);
      const data = await res.json();
      if (res.ok) {
        setFiles(data.files);
      } else {
        setError(data.error ?? 'Falha ao carregar os arquivos.');
      }
    } catch {
      setError('Erro de rede ao carregar os arquivos.');
    } finally {
      setLoading(false);
    }
  }, [zetelId]);

  useEffect(() => {
    load();
  }, [load]);

  const closeWebSearch = useCallback(() => setWebSearchOpen(false), []);
  const onWebImported = useCallback(async () => {
    await load();
    router.refresh(); // badge de status do header (reading_stale)
  }, [load, router]);

  async function onPickFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = ''; // permite re-selecionar o mesmo arquivo
    if (picked.length === 0) return;

    setUploading(true);
    setError(null);
    setProcessMsg(null);
    try {
      for (const file of picked) {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch(`/api/zetels/${zetelId}/files`, { method: 'POST', body: form });
        if (!res.ok) {
          const data = await res.json();
          setError(data.error ?? `Falha ao adicionar "${file.name}".`);
          break;
        }
      }
    } catch {
      setError('Erro de rede ao adicionar arquivos.');
    } finally {
      setUploading(false);
      await load();
      router.refresh(); // badge de status do header (reading_stale)
    }
  }

  async function importLinks(e: React.FormEvent) {
    e.preventDefault();
    const urls = linkText
      .split(/\s+/)
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length === 0) return;
    if (urls.length > MAX_LINKS) {
      setError(`Envie até ${MAX_LINKS} links por vez.`);
      return;
    }

    setImporting(true);
    setError(null);
    setProcessMsg(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/web-sources/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Falha ao importar os links.');
        return;
      }
      const results = data.results as ImportResult[];
      const ok = results.filter((r) => r.status === 'ok').length;
      const failures = results.flatMap((r, i) => (r.status === 'error' ? [{ url: urls[i]!, message: r.message, n: i + 1 }] : []));
      if (ok > 0) {
        // load() limpa o erro; recarrega antes de exibir o resultado.
        await load();
        router.refresh();
        setProcessMsg(`${ok} fonte${ok === 1 ? '' : 's'} importada${ok === 1 ? '' : 's'}. Clique em Processar para atualizar a leitura.`);
      }
      if (failures.length > 0) {
        setError(failures.map((f) => `Link ${f.n}: ${f.message}`).join(' · '));
        setLinkText(failures.map((f) => f.url).join('\n')); // mantém só os que falharam
      } else {
        setLinkText('');
        setLinkOpen(false);
      }
    } catch {
      setError('Erro de rede ao importar os links.');
    } finally {
      setImporting(false);
    }
  }

  /** Relatórios do ChatGPT em `inbox/<slug>/` do canal (SPEC-018); o servidor só devolve contagens. */
  async function importReports() {
    setImportingReports(true);
    setError(null);
    setProcessMsg(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/reports/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Falha ao importar os relatórios.');
        return;
      }
      const { imported, skipped, invalid } = data as { imported: number; skipped: number; invalid: number };
      if (imported > 0) {
        await load();
        router.refresh();
      }
      const parts = [`${imported} relatório${imported === 1 ? '' : 's'} importado${imported === 1 ? '' : 's'}`];
      if (skipped) parts.push(`${skipped} já importado${skipped === 1 ? '' : 's'}`);
      if (invalid) parts.push(`${invalid} recusado${invalid === 1 ? '' : 's'} (fora do formato ou dos limites)`);
      setProcessMsg(parts.join(' · '));
    } catch {
      setError('Erro de rede ao importar os relatórios.');
    } finally {
      setImportingReports(false);
    }
  }

  /** "Buscar do canal" (SPEC-018 RF5): fast-forward do clone local; o servidor só devolve status e contagem. */
  async function fetchChannel() {
    setSyncingChannel(true);
    setError(null);
    setProcessMsg(null);
    try {
      const res = await fetch('/api/channel/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Falha ao buscar do canal.');
        return;
      }
      const { fetched } = data as { fetched: number };
      setProcessMsg(
        fetched > 0
          ? `Canal atualizado (${fetched} commit${fetched === 1 ? '' : 's'} novo${fetched === 1 ? '' : 's'}). Clique em Importar relatórios.`
          : 'O canal não tem novidades.',
      );
    } catch {
      setError('Erro de rede ao buscar do canal.');
    } finally {
      setSyncingChannel(false);
    }
  }

  async function remove(fileId: string) {
    setError(null);
    setConfirmingRemove(null);
    setRemovingId(fileId);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/files/${fileId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? 'Falha ao remover o arquivo.');
      }
    } catch {
      setError('Erro de rede ao remover o arquivo.');
    } finally {
      setRemovingId(null);
      await load();
      router.refresh();
    }
  }

  async function persistOrder(next: ZetelFile[]) {
    try {
      const res = await fetch(`/api/zetels/${zetelId}/files/order`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((f) => f.id) }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? 'Falha ao reordenar.');
        await load();
      } else {
        router.refresh();
      }
    } catch {
      setError('Erro de rede ao reordenar.');
      await load();
    }
  }

  function onDrop(targetIndex: number) {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (from === null || from === targetIndex) return;
    const next = [...files];
    const [moved] = next.splice(from, 1);
    next.splice(targetIndex, 0, moved);
    setFiles(next); // otimista
    persistOrder(next);
  }

  async function processar() {
    setProcessing(true);
    setError(null);
    setProcessMsg(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/process`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        const r = data.result;
        const parts = [`${r.pagesCount} página${r.pagesCount === 1 ? '' : 's'} gerada${r.pagesCount === 1 ? '' : 's'}`];
        if (r.imagesCopied) parts.push(`${r.imagesCopied} imagem(ns) copiada(s)`);
        if (r.imagesBlocked) parts.push(`${r.imagesBlocked} externa(s) bloqueada(s)`);
        if (r.pdfPagesCount) parts.push(`${r.pdfPagesCount} página(s) de PDF extraída(s)`);
        if (r.pdfNoText) parts.push(`${r.pdfNoText} PDF(s) sem texto (OCR não suportado)`);
        if (r.pdfFailed) parts.push(`${r.pdfFailed} PDF(s) com falha na extração`);
        setProcessMsg(parts.join(' · '));
      } else {
        setError(data.error ?? 'Falha ao processar.');
      }
    } catch {
      setError('Erro de rede ao processar.');
    } finally {
      setProcessing(false);
      await load();
      router.refresh(); // atualiza o badge de leitura no header
    }
  }

  if (loading) return <p className="field-hint">Carregando…</p>;

  return (
    <div className={`arquivos-panel${onboarding && files.length === 0 ? ' arquivos-panel--onboarding' : ''}`}>
      {onboarding && files.length === 0 && (
        <div className="source-acquisition-intro">
          <p className="source-acquisition-step">Primeiro passo · Fontes</p>
          <h1>Adicione fontes para começar</h1>
          <p>
            Seu Zetel ganha contexto a partir das fontes que você adicionar. Pesquise um tema na web, cole um link ou
            envie arquivos .md e .pdf.
          </p>
        </div>
      )}
      <div className="list-toolbar source-acquisition-actions">
        <button
          className="btn primary"
          type="button"
          onClick={() => setWebSearchOpen(true)}
          disabled={uploading || processing || importing || importingReports || syncingChannel}
        >
          Pesquisar na web
        </button>
        <button
          className="btn"
          type="button"
          aria-expanded={linkOpen}
          aria-controls="web-link-form"
          onClick={() => setLinkOpen((v) => !v)}
          disabled={uploading || processing || importing || importingReports || syncingChannel}
        >
          Adicionar por link
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading || processing || importing || importingReports || syncingChannel}
        >
          {uploading ? 'Adicionando…' : 'Adicionar arquivos'}
        </button>
        <button
          className="btn"
          type="button"
          onClick={fetchChannel}
          disabled={uploading || processing || importing || importingReports || syncingChannel}
        >
          {syncingChannel ? 'Buscando…' : 'Buscar do canal'}
        </button>
        <button
          className="btn"
          type="button"
          onClick={importReports}
          disabled={uploading || processing || importing || importingReports || syncingChannel}
        >
          {importingReports ? 'Importando…' : 'Importar relatórios'}
        </button>
        {(!onboarding || files.length > 0) && (
          <button
            className="btn"
            type="button"
            onClick={processar}
            disabled={processing || uploading || importing || importingReports || syncingChannel || files.length === 0}
          >
            {processing ? 'Processando…' : 'Processar'}
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".md,.pdf"
          multiple
          hidden
          onChange={onPickFiles}
        />
      </div>

      {/* No onboarding o cartão "Estudar com o ChatGPT" já mostra o campo logo acima. */}
      {!onboarding && (
        <ChatGptShareImport
          zetelId={zetelId}
          onImported={() => {
            void load();
            router.refresh();
          }}
        />
      )}

      {webSearchOpen && (
        <WebSourcesDialog zetelId={zetelId} onClose={closeWebSearch} onImported={onWebImported} />
      )}

      {linkOpen && (
        <form id="web-link-form" className="web-link-form" onSubmit={importLinks}>
          <label className="field-label" htmlFor="web-link-input">
            Links públicos (um por linha, até {MAX_LINKS})
          </label>
          <textarea
            id="web-link-input"
            className="input web-link-input"
            rows={3}
            placeholder="https://pt.wikipedia.org/wiki/Série_de_Fourier"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            disabled={importing}
            autoFocus
          />
          <p className="field-hint">
            O Zetel baixa a página e guarda uma cópia em Markdown (ou o PDF) com o link original. Só conteúdo
            público; páginas com login ou paywall não entram.
          </p>
          <div className="web-link-actions">
            <button className="btn primary" type="submit" disabled={importing || !linkText.trim()}>
              {importing ? 'Importando…' : 'Importar'}
            </button>
            <button className="btn" type="button" onClick={() => setLinkOpen(false)} disabled={importing}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {error && <p className="feedback err">{error}</p>}
      {processMsg && <p className="feedback ok">{processMsg}</p>}

      {files.length === 0 && !onboarding ? (
        <p className="field-hint">Nenhum arquivo ainda. Adicione um arquivo .md ou .pdf para começar.</p>
      ) : files.length > 0 ? (
        <ul className="file-list">
          {files.map((f, index) => {
            const source = sourceLink(f.sourceUrl);
            return (
            <li
              key={f.id}
              className={`file-row${draggingIndex === index ? ' dragging' : ''}`}
              draggable
              onDragStart={() => {
                dragIndex.current = index;
                setDraggingIndex(index);
              }}
              onDragEnd={() => setDraggingIndex(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(index)}
            >
              <span className="drag-handle" aria-hidden="true" title="Arrastar para reordenar">
                ⠿
              </span>
              <div className="file-main">
                <span className="file-name">
                  {f.filename}
                  {f.driftDetected && (
                    <span
                      className="badge warn"
                      title="Este arquivo foi modificado fora do Zetel. Reprocesse para atualizar."
                    >
                      modificado externamente
                    </span>
                  )}
                </span>
                <span className="file-meta">
                  {formatBytes(f.sizeBytes)} · {formatRelative(f.updatedAt)}
                  {source && (
                    <>
                      {' · '}
                      <span className="file-source-site">{source.site}</span>
                      {' · '}
                      <a
                        className="file-source-link"
                        href={source.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir original de ${f.filename} em nova aba`}
                      >
                        abrir original
                      </a>
                    </>
                  )}
                </span>
              </div>
              {/\.(pdf|md)$/i.test(f.filename) && confirmingRemove !== f.id && (
                <button
                  className="btn"
                  type="button"
                  aria-label={`Ler ${f.filename}`}
                  onClick={() => router.push(`?view=leitor&file=${encodeURIComponent(f.id)}`)}
                >
                  Ler
                </button>
              )}
              {f.filename.toLowerCase().endsWith('.pdf') && confirmingRemove !== f.id && (
                <button
                  className="btn"
                  type="button"
                  aria-label={`Estudar ${f.filename}`}
                  onClick={() => router.push(`?view=pdf&file=${encodeURIComponent(f.id)}`)}
                >
                  Estudar
                </button>
              )}
              {confirmingRemove === f.id ? (
                <span className="file-confirm">
                  <button
                    className="btn danger"
                    type="button"
                    disabled={removingId === f.id}
                    onClick={() => remove(f.id)}
                  >
                    {removingId === f.id ? 'Removendo…' : 'Remover'}
                  </button>
                  <button className="btn" type="button" onClick={() => setConfirmingRemove(null)}>
                    Cancelar
                  </button>
                </span>
              ) : (
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={`Remover ${f.filename}`}
                  onClick={() => setConfirmingRemove(f.id)}
                >
                  ✕
                </button>
              )}
            </li>
            );
          })}
        </ul>
      ) : (
        <p className="field-hint">Escolha uma das opções acima para criar a primeira fonte.</p>
      )}
    </div>
  );
}
