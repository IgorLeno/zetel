---
id: "005"
title: "UI de importacao e validacao humana"
status: DRAFT
blocked_by: ["004"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
O Igor importa uma conversa real de estudo colando o link, cura o relatório
destilado e vê a conversa no `CONTEXTO.md`.

## Perfil planejado
`STANDARD`. UI sobre rota existente.

## Criterios de aceitacao
- Configurações: campo "Pasta do export do ChatGPT".
- Cartão "Estudar com o ChatGPT" e Fontes: campo "Link da conversa do
  ChatGPT" + "Importar conversa", com resultado legível (RF8) e atalho para
  Curadoria.
- `docs/CHATGPT_REPORT_TEMPLATE.md` ganha seção "Importar pelo export".
- Validação humana: uma conversa real de voz importada, relatório revisado
  pelo Igor quanto a fidelidade, candidatos curados e listados no
  `CONTEXTO.md`; resultado registrado no handoff.

## Testes
E2E não-live com fixture e mock: colar link, importar, ver resultado.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
Componentes do cartão/Fontes/Configurações, docs, teste E2E não-live.

## Riscos
Igor não ter export recente → mensagem `not_in_export` explica o próximo
passo.
