'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { drawerQuery } from '@/lib/study-drawer';

type ImportStatus = 'imported' | 'new_version' | 'unchanged';

const STATUS_LABEL: Record<ImportStatus, string> = {
  imported: 'Conversa resumida e importada como relatório.',
  new_version: 'Nova versão da conversa importada; a anterior foi substituída.',
  unchanged:
    'Essa conversa já foi importada e não mudou. Se você continuou a conversa, atualize o compartilhamento no ChatGPT.',
};

/**
 * Importar uma conversa pelo link de compartilhamento do ChatGPT (SPEC-021 RF7).
 * O servidor busca, resume pela IA e importa; aqui só vão o link e o resultado.
 */
export function ChatGptShareImport({ zetelId, onImported }: { zetelId: string; onImported?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ImportStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    setError(null);
    try {
      const res = await fetch(`/api/zetels/${zetelId}/conversations/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ link }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Falha ao importar a conversa.');
        return;
      }
      setStatus(data.status as ImportStatus);
      setLink('');
      if (data.status !== 'unchanged') onImported?.();
    } catch {
      setError('Erro de rede ao importar a conversa.');
    } finally {
      setBusy(false);
    }
  }

  const inputId = `chatgpt-share-link-${zetelId}`;
  return (
    <form className="web-link-form chatgpt-share-import" onSubmit={submit} data-testid="chatgpt-share-import">
      <label className="field-label" htmlFor={inputId}>Link de compartilhamento do ChatGPT</label>
      <div className="chatgpt-step-actions">
        <input
          id={inputId}
          className="input"
          type="url"
          inputMode="url"
          placeholder="https://chatgpt.com/share/…"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          disabled={busy}
          required
        />
        <button type="submit" className="btn primary btn-sm" disabled={busy || link.trim() === ''}>
          {busy ? 'Importando…' : 'Importar conversa'}
        </button>
      </div>
      <p className="field-hint">
        No ChatGPT, use <strong>Compartilhar</strong> e cole o link. O Zetel guarda só um resumo da conversa, não ela
        inteira. Quem tiver o link vê a conversa; depois de importar, você pode apagar o compartilhamento no ChatGPT.
      </p>
      {busy && <p className="field-hint" role="status">Buscando e resumindo a conversa… pode levar até um minuto.</p>}
      {status && (
        <div className="chatgpt-notice ok" role="status" data-testid="chatgpt-share-result">
          <span>{STATUS_LABEL[status]}</span>
          {status !== 'unchanged' && (
            <Link
              className="btn primary btn-sm"
              href={`${pathname}?${drawerQuery(searchParams.toString(), 'curadoria')}`}
              replace
              scroll={false}
            >
              Revisar na Curadoria
            </Link>
          )}
        </div>
      )}
      {error && <p className="feedback err" role="alert">{error}</p>}
    </form>
  );
}
