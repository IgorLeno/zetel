import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Apaga vault, banco e repositórios da run; os specs do curador dividem a mesma raiz. */
export default function globalTeardown(): void {
  const root = process.env.ZETEL_E2E_CURATOR_ROOT;
  // Defesa extra: só apaga a raiz que o playwright.config criou em tmpdir.
  if (root?.startsWith(join(tmpdir(), 'zetel-e2e-curator-'))) rmSync(root, { recursive: true, force: true });
}
