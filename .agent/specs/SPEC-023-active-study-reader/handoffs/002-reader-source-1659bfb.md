---
task_id: "002"
delivery_commit: 1659bfb
remote: "origin/main"
closed_at: 2026-12-29
---

# Handoff 002 — Texto do material no servidor

- FULL, duas revisões PASS sem bloqueio; focados, build, test:ci, coverage,
  typecheck e diff-check PASS.
- Entregue: `lib/reader-source.ts`, `lib/reader-http.ts`, GET do leitor e rota de
  imagens. Reuso: `resolveArquivo` (de `lib/focus.ts`) e `readBounded`.

## Para a 003

- Recortar o contêiner do Markdown (`contain: paint`): fórmula hostil dentro de
  link gera caixa clicável enorme. Cobrir no E2E.
- `needs_processing` pode persistir após reprocessar (extração de PDF falhou,
  arquivo anterior ausente): a tela não pode entrar em laço.
- Ids de título entram sem prefixo no DOM: procurar âncoras só dentro do contêiner.
- Markdown com aninhamento absurdo pode dar 500 sem JSON: tratar na tela.

## Pendências menores

- Testes de Markdown junto com PDF no mesmo Zetel e de arquivo anterior alterado.
- Imagens com espaço ou acento no nome: correção em commit próprio, a pedido do Igor.
- Não verificado: rotas em servidor Next real (o E2E da 003 cobre).
