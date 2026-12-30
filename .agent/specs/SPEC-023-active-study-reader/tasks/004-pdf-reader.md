---
id: "004"
title: "Ler PDF na tela"
status: SESSION_CLOSED
blocked_by: ["003"]
writer: null
reviewer: null
commit: 5ae0f30
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/004-pdf-reader-5ae0f30.md
execution_profile: STANDARD
profile_justification: "Visao de PDF sobre rota e leitor ja revisados, com E2E offline; sem banco nem rota nova."
validation: PASS
validated_at: "2026-12-30T14:35:10.378Z"
---

## Objetivo
Ler PDF na tela com o mesmo comportamento.

Passos, interfaces e valores exatos: "Tarefa 4" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- A faixa cobre as linhas do PDF em qualquer zoom.
- Página sem texto não trava a leitura.
- A visão atual de PDF não muda.

## Testes
Os testes listados na "Tarefa 4" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 4".

## Riscos
PDF de duas colunas fora de ordem → limite conhecido; rolagem manual.
