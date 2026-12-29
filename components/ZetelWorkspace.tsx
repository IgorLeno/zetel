'use client';

import { Suspense, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArquivosPanel } from './ArquivosPanel';
import { LeituraPanel } from './LeituraPanel';
import { ArtefatosPanel } from './ArtefatosPanel';
import { NotasPanel } from './NotasPanel';
import { CuradoriaPanel } from './CuradoriaPanel';
import { PdfStudyView } from './PdfStudyView';
import { StudyReader } from './reader/StudyReader';
import { PartnerSheet } from './PartnerSheet';
import { ChatGptStudyCard } from './ChatGptStudyCard';
import { isDrawerView, type DrawerView } from '@/lib/study-drawer';

export type { DrawerView } from '@/lib/study-drawer';
export { StudyDrawerButton } from './StudyDrawerButton';

type ReadingView = 'tecnico' | 'guia-estudo';

const NOTE_TABS: { view: DrawerView; label: string; tipo: 'rapida' | 'literatura' | 'elaborada' | 'minha-nota' }[] = [
  { view: 'notas-rapidas', label: 'Rápidas', tipo: 'rapida' },
  { view: 'notas-literatura', label: 'Literatura', tipo: 'literatura' },
  { view: 'notas-elaboradas', label: 'Elaboradas', tipo: 'elaborada' },
  { view: 'notas-do-usuario', label: 'Minhas', tipo: 'minha-nota' },
];

function WorkspaceView({
  zetelId,
  slug,
  hasSources,
  readingStale,
  lastBuiltAt,
  originalPdfId,
}: {
  zetelId: string;
  slug: string;
  hasSources: boolean;
  readingStale: boolean;
  lastBuiltAt: string | null;
  originalPdfId: string | null;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const rawView = searchParams.get('view') ?? 'tecnico';
  // `view` antigo com nome de gaveta (links salvos) abre a gaveta sobre a leitura.
  const legacyDrawer = isDrawerView(rawView) ? rawView : null;
  const rawPanel = searchParams.get('painel');
  const drawer: DrawerView | null = isDrawerView(rawPanel) ? rawPanel : legacyDrawer;
  const view: ReadingView | 'pdf' | 'leitor' = rawView === 'pdf' || rawView === 'leitor' ? rawView
    : rawView === 'guia-estudo' ? 'guia-estudo' : 'tecnico';
  const fullView = view === 'pdf' || view === 'leitor' ? view : null;
  const fileId = fullView ? searchParams.get('file') : null;

  const drawerHref = useCallback((next: DrawerView | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (isDrawerView(params.get('view'))) params.set('view', 'tecnico');
    if (next) params.set('painel', next);
    else params.delete('painel');
    const qs = params.toString();
    return `${pathname}${qs ? `?${qs}` : ''}`;
  }, [pathname, searchParams]);

  const closeDrawer = useCallback(() => router.replace(drawerHref(null), { scroll: false }), [drawerHref, router]);

  const noteTab = NOTE_TABS.find((tab) => tab.view === drawer);
  const drawerSheet = drawer && (
    <PartnerSheet title="Fontes, notas e artefatos" subtitle="Tudo deste estudo, sem sair da conversa." onClose={closeDrawer} wide>
      <nav className="drawer-tabs" aria-label="Seções do estudo">
        <Link replace scroll={false} href={drawerHref('arquivos')} className={drawer === 'arquivos' ? 'on' : ''}>Fontes</Link>
        <Link replace scroll={false} href={drawerHref(noteTab ? noteTab.view : 'notas-rapidas')} className={noteTab ? 'on' : ''}>Notas</Link>
        <Link replace scroll={false} href={drawerHref('curadoria')} className={drawer === 'curadoria' ? 'on' : ''}>Curadoria</Link>
        <Link replace scroll={false} href={drawerHref('artefatos')} className={drawer === 'artefatos' ? 'on' : ''}>Artefatos</Link>
      </nav>
      {noteTab && (
        <nav className="drawer-subtabs" aria-label="Tipos de nota">
          {NOTE_TABS.map((tab) => (
            <Link key={tab.view} replace scroll={false} href={drawerHref(tab.view)} className={tab.view === drawer ? 'on' : ''}>
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      <div className="drawer-content">
        {drawer === 'arquivos' && <ArquivosPanel zetelId={zetelId} />}
        {noteTab && (
          <div data-testid={`${noteTab.view}-panel`}>
            <NotasPanel key={noteTab.tipo} zetelId={zetelId} tipo={noteTab.tipo} />
          </div>
        )}
        {drawer === 'curadoria' && <CuradoriaPanel zetelId={zetelId} />}
        {drawer === 'artefatos' && <ArtefatosPanel zetelId={zetelId} />}
      </div>
    </PartnerSheet>
  );

  if (!hasSources) {
    // Sem fontes não há chat interno nem leitura: o estudo pelo ChatGPT vem primeiro.
    return (
      <div className="zetel-workspace zetel-workspace--onboarding">
        <ChatGptStudyCard zetelId={zetelId} slug={slug} showDrawerButton={false} />
        <ArquivosPanel zetelId={zetelId} onboarding />
        {drawerSheet}
      </div>
    );
  }

  return (
    <div className="zetel-workspace">
      {/* LeituraPanel always mounted (M6-3: never unmount to preserve streams); drawer overlays it. */}
      <div style={{ display: fullView ? 'none' : 'contents' }}>
        <LeituraPanel
          zetelId={zetelId}
          slug={slug}
          readingStale={readingStale}
          lastBuiltAt={lastBuiltAt}
          originalPdfId={originalPdfId}
          selectedMode={view === 'guia-estudo' ? 'guia-estudo' : 'tecnico'}
          chatActive={!fullView}
        />
      </div>
      {view === 'pdf' && (fileId ? (
        <PdfStudyView key={fileId} zetelId={zetelId} fileId={fileId} />
      ) : (
        <p className="feedback err">Nenhum PDF selecionado. Abra um PDF em Fontes & notas.</p>
      ))}
      {view === 'leitor' && (fileId ? (
        <StudyReader key={fileId} zetelId={zetelId} fileId={fileId} />
      ) : (
        <p className="feedback err">Nenhum material selecionado. Abra um material em Fontes & notas.</p>
      ))}

      {drawerSheet}
    </div>
  );
}

export function ZetelWorkspace(props: {
  zetelId: string;
  slug: string;
  hasSources: boolean;
  readingStale: boolean;
  lastBuiltAt: string | null;
  originalPdfId: string | null;
}) {
  return (
    <Suspense fallback={null}>
      <WorkspaceView {...props} />
    </Suspense>
  );
}
