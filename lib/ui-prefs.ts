import { readBargeInPref } from '@/lib/barge-in';
import type { ScrollMode } from '@/lib/reader-core';

/**
 * Preferências de UI em cookie (SPEC-008). `localStorage` é isolado por origem
 * — porta incluída —, então as preferências mudavam conforme a porta do dev;
 * cookies de `localhost` são compartilhados entre portas. Puro e client-safe:
 * cookie e `localStorage` são injetáveis para teste em node.
 */

export type UiPref<T> = {
  cookie: string;
  /** Chave antiga no `localStorage`, migrada uma vez e removida; ausente em preferência nova. */
  legacyKey?: string;
  parse(raw: string | null): T;
  /** `null` = nada a gravar (sem preferência). */
  serialize(value: T): string | null;
};

export type UiPrefDeps = {
  getCookies(): string;
  setCookie(cookie: string): void;
  local(): Pick<Storage, 'getItem' | 'removeItem'> | null;
};

export type VoicePrefs = { micAtivo: boolean; autoPlay: boolean; bargeIn: boolean };

const ONE_YEAR_S = 60 * 60 * 24 * 365;

export function readCookie(cookies: string, name: string): string | null {
  for (const part of cookies.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1 || part.slice(0, eq).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

export function serializeCookie(name: string, value: string): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR_S}; SameSite=Lax`;
}

/** Objeto gravado no cookie; vazio se ausente ou corrompido (o chamador aplica os padrões). */
function parseObject(raw: string | null): Record<string, unknown> {
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (typeof parsed === 'object' && parsed !== null) return parsed as Record<string, unknown>;
  } catch {
    /* corrompido: padrões */
  }
  return {};
}

export function parseVoicePrefs(raw: string | null): VoicePrefs {
  const p = parseObject(raw);
  return { micAtivo: p.micAtivo === true, autoPlay: p.autoPlay === true, bargeIn: readBargeInPref(raw) };
}

export function parseMaterialOpen(raw: string | null): boolean | null {
  return raw === 'true' ? true : raw === 'false' ? false : null;
}

export const VOICE_PREFS: UiPref<VoicePrefs> = {
  cookie: 'zetel-voice-prefs',
  legacyKey: 'zetel_voice_prefs',
  parse: parseVoicePrefs,
  serialize: (v) => JSON.stringify({ micAtivo: v.micAtivo, autoPlay: v.autoPlay, bargeIn: v.bargeIn }),
};

export const MATERIAL_OPEN: UiPref<boolean | null> = {
  cookie: 'zetel-material-open',
  legacyKey: 'zetel_material_open',
  parse: parseMaterialOpen,
  serialize: (v) => (v === null ? null : String(v)),
};

/** Leitor (SPEC-023). */
export interface ReaderPrefs {
  /** Palavras por minuto. */
  wpm: number;
  /** Linhas destacadas. */
  band: 1 | 3 | 5 | 7 | 9 | 11;
  scroll: ScrollMode;
  /** Linhas entre rolagens, no modo `every`. */
  every: 1 | 3 | 5 | 10;
  zoom: number;
  /** Frequência das interrupções. */
  density: 'menos' | 'normal' | 'mais';
  /** Fração do lado direito ocupada pelo visual. */
  split: number;
  chatOpen: boolean;
}

export function parseReaderPrefs(raw: string | null): ReaderPrefs {
  const p = parseObject(raw);
  const number = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' ? Math.min(max, Math.max(min, value)) : fallback;
  const option = <T>(value: unknown, options: readonly T[], fallback: T) =>
    options.includes(value as T) ? (value as T) : fallback;
  return {
    wpm: number(p.wpm, 100, 350, 200),
    band: option(p.band, [1, 3, 5, 7, 9, 11] as const, 3),
    scroll: option(p.scroll, ['zone', 'every', 'manual'] as const, 'zone'),
    every: option(p.every, [1, 3, 5, 10] as const, 3),
    // Passos de 0,1 somados acumulam erro de ponto flutuante.
    zoom: Math.round(number(p.zoom, 0.7, 2, 1) * 10) / 10,
    density: option(p.density, ['menos', 'normal', 'mais'] as const, 'normal'),
    split: number(p.split, 0.2, 0.8, 0.6),
    chatOpen: p.chatOpen !== false,
  };
}

export const READER_PREFS: UiPref<ReaderPrefs> = {
  cookie: 'zetel-reader-prefs',
  parse: parseReaderPrefs,
  serialize: (v) => JSON.stringify(v),
};

function browserDeps(): UiPrefDeps {
  return {
    getCookies: () => document.cookie,
    setCookie: (cookie) => {
      document.cookie = cookie;
    },
    // O acesso a `localStorage` pode lançar (SecurityError) em contexto restrito.
    local: () => localStorage,
  };
}

function writeCookie(pref: UiPref<unknown>, value: string, deps: UiPrefDeps): boolean {
  try {
    deps.setCookie(serializeCookie(pref.cookie, value));
    // Cookies bloqueados falham em silêncio; só a releitura confirma a gravação.
    return readCookie(deps.getCookies(), pref.cookie) === value;
  } catch {
    return false;
  }
}

/**
 * Cookie vence. Sem cookie, o valor antigo do `localStorage` desta porta é
 * migrado. A chave antiga só é removida quando o cookie está garantido, para
 * nunca perder a preferência com cookies bloqueados.
 */
export function readUiPref<T>(pref: UiPref<T>, deps: UiPrefDeps = browserDeps()): T {
  let raw: string | null = null;
  try {
    raw = readCookie(deps.getCookies(), pref.cookie);
  } catch {
    /* cookie indisponível */
  }

  try {
    const local = deps.local();
    const legacy = pref.legacyKey ? local?.getItem(pref.legacyKey) ?? null : null;
    if (local && pref.legacyKey && legacy !== null) {
      let safe = raw !== null;
      if (!safe) {
        const migrated = pref.serialize(pref.parse(legacy));
        // Valor antigo sem preferência válida: nada a migrar, só limpar.
        safe = migrated === null || writeCookie(pref, migrated, deps);
        if (migrated !== null && safe) raw = migrated;
        else if (!safe) raw = legacy;
      }
      if (safe) local.removeItem(pref.legacyKey);
    }
  } catch {
    /* localStorage indisponível: segue só com o cookie */
  }

  return pref.parse(raw);
}

export function writeUiPref<T>(pref: UiPref<T>, value: T, deps: UiPrefDeps = browserDeps()): void {
  const serialized = pref.serialize(value);
  if (serialized !== null) writeCookie(pref, serialized, deps);
}
