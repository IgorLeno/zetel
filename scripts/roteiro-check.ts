/**
 * pnpm roteiro:check <slug> — valida os roteiros de um Zetel com o mesmo
 * validador do leitor. Sai com 1 se houver erro. Só lê o banco e o vault.
 */
import Database from 'better-sqlite3';
import { existsSync, lstatSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { detectImageType } from '@/lib/channel-inbox';
import { DB_PATH } from '@/lib/paths';
import { loadReaderSource, type ReaderSourceFailure } from '@/lib/reader-source';
import { getSetting } from '@/lib/settings';
import { loadScript, readScriptAsset, scriptDir } from '@/lib/study-script-service';

const FAILURES: Record<ReaderSourceFailure, string> = {
  needs_processing: 'a fonte precisa ser processada no Zetel antes da validação',
  no_text: 'a fonte não tem texto',
  missing_file: 'o arquivo da fonte não está no vault',
};

/** Pastas de `roteiros/` que têm `roteiro.json`, inclusive como link (o validador recusa). */
function scriptFolders(root: string): string[] {
  let names: string[];
  try {
    names = readdirSync(root);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return names.filter((name) => {
    try {
      return !!lstatSync(join(root, name, 'roteiro.json'));
    } catch {
      return false;
    }
  });
}

async function check(slug: string | undefined): Promise<boolean> {
  if (!slug) throw new Error('Uso: pnpm roteiro:check <slug>');
  if (!existsSync(DB_PATH)) throw new Error('Banco do Zetel não encontrado.');

  const db = new Database(DB_PATH, { readonly: true, fileMustExist: true });
  // `getDb()` devolve esta conexão em vez de abrir outra, que aplicaria migrations.
  globalThis.__zetelDb = db;
  try {
    const vaultPath = getSetting('vault_path');
    if (!vaultPath) throw new Error('Vault não configurado.');
    const zetel = db.prepare('SELECT id FROM zetels WHERE slug = ? AND trashed_at IS NULL').get(slug) as
      | { id: string }
      | undefined;
    if (!zetel) throw new Error('Zetel não encontrado.');
    const files = db
      .prepare('SELECT id, filename FROM zetel_files WHERE zetel_id = ? ORDER BY order_index ASC')
      .all(zetel.id) as { id: string; filename: string }[];

    const folders = scriptFolders(dirname(scriptDir(vaultPath, slug, 'x')));
    if (folders.length === 0) console.log('Nenhum roteiro encontrado.');

    let ok = true;
    const fail = (message: string) => {
      ok = false;
      console.log(`  erro   ${message}`);
    };
    for (const folder of folders) {
      const sources = files.filter((file) => basename(scriptDir(vaultPath, slug, file.filename)) === folder);
      if (sources.length === 0) {
        console.log(folder);
        fail('nenhuma fonte do Zetel corresponde a esta pasta');
      }
      for (const file of sources) {
        console.log(`${folder} (${file.filename})`);
        const result = await loadReaderSource(db, vaultPath, zetel.id, file.id);
        if (!result || 'failure' in result) {
          fail(FAILURES[result?.failure ?? 'missing_file']);
          continue;
        }
        const loaded = loadScript(vaultPath, slug, result.source);
        if (loaded.status === 'invalid') loaded.errors.forEach(fail);
        if (loaded.status !== 'ok') continue;
        for (const cue of loaded.script.cues) {
          if (cue.type !== 'visual') continue;
          const bytes = readScriptAsset(vaultPath, slug, file.filename, cue.asset);
          if (!bytes) fail(`${cue.id}: o arquivo de "asset" passa de 10 MB ou não pôde ser lido.`);
          else if (cue.kind !== 'scene' && detectImageType(bytes) !== extname(cue.asset).slice(1)) {
            fail(`${cue.id}: o conteúdo de "asset" não é do tipo da extensão.`);
          }
        }
        const { cues, warnings } = loaded.resolved;
        for (const warning of warnings) console.log(`  aviso  ${warning}`);
        console.log(`  ok     revisão ${loaded.script.revision}, itens no lugar: ${cues.length}`);
      }
    }
    return ok;
  } finally {
    db.close();
  }
}

check(process.argv[2]).then(
  (ok) => {
    process.exitCode = ok ? 0 : 1;
  },
  (error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  },
);
