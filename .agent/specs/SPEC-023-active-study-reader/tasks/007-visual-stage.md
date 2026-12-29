---
id: "007"
title: "Visual ao lado do texto"
status: DRAFT
blocked_by: ["006"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Mostrar o visual do trecho ao lado do texto.

Passos, interfaces e valores exatos: "Tarefa 7" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`FULL`, duas revisões.

## Criterios de aceitacao
- O visual troca na linha prevista.
- Cena roda sem rede e sem a origem do app.
- Caminho com saída, link simbólico e tipo falso são recusados.

## Testes
Os testes listados na "Tarefa 7" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
FULL: `pnpm build`, `pnpm test:ci`, `pnpm test:coverage`, `pnpm typecheck`, `git diff --check`.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 7".

## Riscos
Cena navegar o próprio iframe → só entram cenas revisadas; risco residual aceito no desenho.
