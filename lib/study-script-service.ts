import { lstatSync, realpathSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { FileRejected, readBounded } from './channel-inbox';
import type { ReaderSource } from './reader-source';
import { ASSET_RE, parseStudyScript, resolveScript, type StudyScript } from './study-script';
import { slugify } from './zetel-service';

/** Leitura do roteiro no vault (SPEC-023, §7.1). O app só lê esta pasta. */

const MAX_SCRIPT_BYTES = 2 * 1024 * 1024;
/** Cena autocontida (imagens em `data:`) ou imagem. */
const MAX_ASSET_BYTES = 10 * 1024 * 1024;

/** `zetels/<slug>/roteiros/<material>`, com o slug do nome do arquivo de origem. */
export function scriptDir(vaultPath: string, slug: string, filename: string): string {
  const material = slugify(basename(filename, extname(filename)));
  return join(vaultPath, 'zetels', slug, 'roteiros', material);
}

/** Arquivo regular dentro de `dir`, sem link simbólico no caminho nem hard link. */
function isRegularInside(dir: string, asset: string): boolean {
  const path = join(dir, asset);
  try {
    const stat = lstatSync(path);
    return stat.isFile() && stat.nlink === 1 && realpathSync(path) === path;
  } catch {
    return false;
  }
}

/** Bytes de uma cena ou imagem do roteiro; `null` para qualquer outro arquivo ou caminho. */
export function readScriptAsset(vaultPath: string, slug: string, filename: string, asset: string): Buffer | null {
  if (!ASSET_RE.test(asset)) return null;
  try {
    const dir = scriptDir(realpathSync(vaultPath), slug, filename);
    return isRegularInside(dir, asset) ? readBounded(join(dir, asset), MAX_ASSET_BYTES) : null;
  } catch {
    return null;
  }
}

/** Nunca lança por conteúdo ruim: roteiro recusado não pode impedir a leitura. */
export function loadScript(
  vaultPath: string,
  slug: string,
  source: ReaderSource,
):
  | { status: 'none' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; script: StudyScript; resolved: ReturnType<typeof resolveScript> } {
  const invalid = (...errors: string[]) => ({ status: 'invalid' as const, errors });

  let dir: string;
  let bytes: Buffer;
  try {
    dir = scriptDir(realpathSync(vaultPath), slug, source.filename);
    // Caminho real diferente do esperado = symlink em alguma pasta abaixo do vault.
    if (realpathSync(dir) !== dir) return invalid('roteiro: a pasta não pode ser um link simbólico.');
    bytes = readBounded(join(dir, 'roteiro.json'), MAX_SCRIPT_BYTES);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'none' };
    if (!(error instanceof FileRejected)) return invalid('roteiro: não foi possível ler roteiro.json.');
    if (error.reason === 'missing') return { status: 'none' };
    return invalid(
      error.reason === 'too_large'
        ? 'roteiro: roteiro.json passa de 2 MB.'
        : 'roteiro: roteiro.json precisa ser um arquivo regular, sem links.',
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return invalid('roteiro: roteiro.json não é um JSON válido em UTF-8.');
  }

  const parsed = parseStudyScript(raw);
  if ('errors' in parsed) return { status: 'invalid', errors: parsed.errors };
  const { script } = parsed;
  const resolved = resolveScript(script, source);
  const errors = [...resolved.errors];
  for (const cue of script.cues) {
    if (cue.type === 'visual' && !isRegularInside(dir, cue.asset)) {
      errors.push(`${cue.id}: arquivo de "asset" ausente na pasta do roteiro ou não regular.`);
    }
  }
  return errors.length ? { status: 'invalid', errors } : { status: 'ok', script, resolved };
}
