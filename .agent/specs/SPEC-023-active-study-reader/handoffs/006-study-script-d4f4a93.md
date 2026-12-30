---
task_id: "006"
delivery_commit: d4f4a93
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 006 — Formato e validação do roteiro

- STANDARD; a revisão bloqueou uma vez (roteiro com erros demais derrubava o GET),
  a correção foi reavaliada e deu PASS. Focados, test:ci, typecheck e diff-check PASS.
- Entregue: `lib/text-match.ts`, `lib/study-script.ts`,
  `lib/study-script-service.ts`, campo `script` no GET do leitor e
  `pnpm roteiro:check <slug>`.
- O GET não envia `expected` nem `reference_answer`.

## Limites conhecidos

- `a.pdf` e `a.md` no mesmo Zetel dividem a pasta `roteiros/a/`; o arquivo que não
  está em `source.file` aparece com roteiro inválido.
- Na busca de trechos, todo hífen é ignorado.
- Com o app fechado, o verificador deixa `zetel.db-shm` e um `zetel.db-wal` vazio
  ao lado do banco; o banco não muda.
- A lista de erros do roteiro para em 100, sem avisar que foi cortada.
