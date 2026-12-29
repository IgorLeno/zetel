---
task_id: "001"
delivery_commit: 071707a
remote: "nenhum (commit local na main; push aguarda resposta do Igor sobre 16 commits anteriores)"
closed_at: 2026-12-29
---

# Handoff 001 — Regras de leitura

- STANDARD, uma revisão PASS sem bloqueio; focados, typecheck e diff-check PASS.
- "PUSHED" só satisfaz a state machine: não houve push.
- Entregue: `types/study-reader.ts`, `lib/reader-core.ts`, `lib/reader-lines.ts`.
- PDF: a linha fecha só por `hasEOL` ou no último item; a mediana usa só avanços
  positivos, porque troca de coluna volta ao topo.
- Pendências menores da revisão (testes): alturas diferentes em `sameRow` e palavra
  partida entre itens do PDF. Cobrir na tarefa 004.
- Não verificado: medição real no DOM e no pdf.js (tarefas 003 e 004).
