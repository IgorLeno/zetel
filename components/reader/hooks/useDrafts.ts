import { useMemo } from 'react';

/** Respostas digitadas que o servidor ainda não guardou. Ficam na aba: recarregar ou sair do leitor não as perde. */
export function useDrafts(fileId: string) {
  return useMemo(() => {
    const key = `zetel.reader.drafts.${fileId}`;
    let drafts: Record<string, string> | null = null;
    const load = (): Record<string, string> => {
      if (drafts) return drafts;
      try {
        drafts = { ...JSON.parse(sessionStorage.getItem(key) ?? '{}') };
      } catch {
        drafts = {}; // corrompido ou armazenamento bloqueado
      }
      return drafts!;
    };
    return {
      get: (id: string) => load()[id] ?? '',
      /** Texto vazio apaga. */
      set(id: string, text: string) {
        const all = load();
        if (text) all[id] = text;
        else delete all[id];
        try {
          sessionStorage.setItem(key, JSON.stringify(all));
        } catch {
          /* sem armazenamento: o rascunho vale até recarregar */
        }
      },
    };
  }, [fileId]);
}
