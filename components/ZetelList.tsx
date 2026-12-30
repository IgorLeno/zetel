'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Zetel } from '@/types/zetel';
import { formatRelative } from '@/lib/relative-time';
import { Modal } from './Modal';

type Dialog =
  | { kind: 'create' }
  | { kind: 'rename'; zetel: Zetel }
  | { kind: 'trash'; zetel: Zetel }
  | null;

export interface ZetelStats {
  sources: number;
  sessions: number;
  lastActiveAt: string | null;
}

const COVERS = ['pessego', 'lavanda', 'mel', 'salvia', 'rosa', 'noite', 'ceu', 'terracota'] as const;

/** Cor de capa estável por slug — o mesmo estudo sempre com a mesma cara. */
function coverFor(slug: string) {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  return COVERS[hash % COVERS.length]!;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function ZetelList({ initial, stats = {} }: { initial: Zetel[]; stats?: Record<string, ZetelStats> }) {
  const router = useRouter();
  const [zetels, setZetels] = useState(initial);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [navigating, startNavigation] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const opening = navigating ? target : null;

  function open(slug: string) {
    if (slug === opening) return; // clicar de novo recomeçaria a abertura do zero
    setTarget(slug);
    startNavigation(() => router.push(`/zetel/${slug}`));
  }

  // Mantém a lista em sincronia quando o server component revalida (router.refresh).
  useEffect(() => setZetels(initial), [initial]);

  // Fecha o menu de contexto ao clicar fora ou pressionar Escape.
  useEffect(() => {
    if (!menuId) return;
    function onPointerDown(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuId(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuId(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuId]);

  function refresh() {
    router.refresh();
  }

  const dialogs = (
    <>
      {dialog?.kind === 'create' && (
        <CreateDialog onClose={() => setDialog(null)} onCreated={(slug) => router.push(`/zetel/${slug}`)} />
      )}
      {dialog?.kind === 'rename' && (
        <RenameDialog zetel={dialog.zetel} onClose={() => setDialog(null)} onDone={refresh} />
      )}
      {dialog?.kind === 'trash' && (
        <TrashDialog zetel={dialog.zetel} onClose={() => setDialog(null)} onDone={() => {
          setZetels((current) => current.filter((z) => z.id !== dialog.zetel.id));
          refresh();
        }} />
      )}
    </>
  );

  return (
    <section className="home-section" aria-labelledby="home-studies">
      <div className="home-row">
        <h2 id="home-studies">Seus estudos</h2>
      </div>

      <ul className="zetel-list">
        {zetels.map((z) => {
          const info = stats[z.id];
          const when = info?.lastActiveAt ?? z.updatedAt;
          return (
            <li key={z.id} className="zetel-row" style={{ '--cc': `var(--partner-${coverFor(z.slug)})` } as React.CSSProperties}>
              <button
                className="zetel-open"
                type="button"
                aria-busy={opening === z.slug}
                onClick={() => open(z.slug)}
              >
                <span className="zetel-cover" aria-hidden>
                  <span>{z.displayName.trim().charAt(0).toUpperCase() || 'Z'}</span>
                </span>
                <span className="zetel-name">{z.displayName}</span>
                <span className="zetel-meta">
                  {opening === z.slug
                    ? 'Abrindo…'
                    : <>{info ? `${plural(info.sources, 'fonte', 'fontes')} · ` : ''}{formatRelative(when)}</>}
                </span>
              </button>

              <div className="zetel-menu-wrap" ref={menuId === z.id ? menuRef : undefined}>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={`Ações de ${z.displayName}`}
                  aria-expanded={menuId === z.id}
                  onClick={() => setMenuId((current) => current === z.id ? null : z.id)}
                >
                  ⋯
                </button>
                {menuId === z.id && (
                  <div className="ctx-menu">
                    <button
                      className="ctx-item"
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        setDialog({ kind: 'rename', zetel: z });
                      }}
                    >
                      Renomear
                    </button>
                    <button
                      className="ctx-item danger"
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        setDialog({ kind: 'trash', zetel: z });
                      }}
                    >
                      Mover para lixeira
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
        <li className="zetel-row zetel-row--new">
          <button className="zetel-open" type="button" onClick={() => setDialog({ kind: 'create' })}>
            <span className="zetel-new-plus" aria-hidden>+</span>
            <span className="zetel-name">Novo estudo</span>
            <span className="zetel-meta">Dê um nome e traga suas fontes</span>
          </button>
        </li>
      </ul>

      {dialogs}
    </section>
  );
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (slug: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/zetels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name }),
      });
      const data = await res.json();
      if (res.ok && typeof data.zetel?.slug === 'string') {
        onClose();
        onCreated(data.zetel.slug);
      } else {
        setError(data.error ?? 'Falha ao criar o Zetel.');
      }
    } catch {
      setError('Erro de rede ao criar o Zetel.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Novo estudo" onClose={onClose}>
      <div className="field">
        <label className="field-label" htmlFor="new-zetel-name">
          Sobre o que vamos estudar?
        </label>
        <input
          id="new-zetel-name"
          placeholder="Ex.: Termodinâmica, Direito Civil, Kant…"
          className="input"
          type="text"
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !saving && submit()}
        />
        {error && <p className="feedback err">{error}</p>}
      </div>
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={saving}>
          Cancelar
        </button>
        <button className="btn primary" type="button" onClick={submit} disabled={saving}>
          {saving ? 'Criando…' : 'Criar'}
        </button>
      </div>
    </Modal>
  );
}

function RenameDialog({
  zetel,
  onClose,
  onDone,
}: {
  zetel: Zetel;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(zetel.displayName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/zetels/${zetel.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name }),
      });
      const data = await res.json();
      if (res.ok) {
        onClose();
        onDone();
      } else {
        setError(data.error ?? 'Falha ao renomear o Zetel.');
      }
    } catch {
      setError('Erro de rede ao renomear o Zetel.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Renomear Zetel" onClose={onClose}>
      <div className="field">
        <label className="field-label" htmlFor="rename-zetel-name">
          Nome do Zetel
        </label>
        <input
          id="rename-zetel-name"
          className="input"
          type="text"
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !saving && submit()}
        />
        {error && <p className="feedback err">{error}</p>}
      </div>
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={saving}>
          Cancelar
        </button>
        <button className="btn primary" type="button" onClick={submit} disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </Modal>
  );
}

function TrashDialog({
  zetel,
  onClose,
  onDone,
}: {
  zetel: Zetel;
  onClose: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit() {
    setWorking(true);
    setError(null);
    try {
      const res = await fetch(`/api/zetels/${zetel.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        onClose();
        onDone();
      } else {
        setError(data.error ?? 'Falha ao mover para a lixeira.');
      }
    } catch {
      setError('Erro de rede ao mover para a lixeira.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <Modal title="Mover para a lixeira" onClose={onClose}>
      <p className="modal-text">Mover &ldquo;{zetel.displayName}&rdquo; para a lixeira?</p>
      {error && <p className="feedback err">{error}</p>}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={working}>
          Cancelar
        </button>
        <button className="btn danger" type="button" onClick={submit} disabled={working}>
          {working ? 'Movendo…' : 'Mover para lixeira'}
        </button>
      </div>
    </Modal>
  );
}
