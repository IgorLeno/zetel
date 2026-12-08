---
id: "001"
title: "Chat sem fontes no servidor"
status: DRAFT
blocked_by: []
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Garantir, com teste, que um turno de chat num Zetel sem fontes funciona e que
o parceiro sabe que não há material.

## Perfil planejado
`STANDARD`, até uma revisão. Prompt e testes; sem banco nem segurança.

## Criterios de aceitacao
- Rota do chat com Zetel sem arquivos, sem `pageIndex` e sem Guia → 200,
  sem `DADOS DE FONTE`, `sources` vazio (RF1).
- Linha de RF2 presente só quando o turno não tem fontes, página nem Guia.
- Sugestão de conceito com `fontes: []` aceita sem fontes.

## Testes
Integração da rota com OpenRouter mockado; unit de
`buildOpenRouterMessages` com e sem fontes.

## Gates
STANDARD: focados, `pnpm test:ci`, `pnpm typecheck`, `git diff --check`.

## Escopo
`lib/chat-prompt.ts`, testes.

## Riscos
Mudar o prompt de turnos com fonte → teste garante a linha só sem fonte.
