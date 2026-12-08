---
id: "002"
title: "Conversar com o Zetel na tela sem fontes"
status: DRAFT
blocked_by: ["001"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
O Igor abre um Zetel vazio, clica "Conversar com o Zetel" e conversa com o
agente nativo, podendo voltar ao cartão do ChatGPT.

## Perfil planejado
`STANDARD`. UI sobre componentes existentes.

## Criterios de aceitacao
- Botão "Conversar com o Zetel" no cartão do layout sem fontes (RF3).
- `ChatPanel` montado só após o clique, com foco nulo (RNF3).
- "Estudar com o ChatGPT" volta ao cartão sem desmontar o chat (RF4).
- Com a primeira fonte, layout normal e mesmas sessões (RF5).
- Foco no campo de mensagem ao abrir (RNF4).
- Validação humana: uma conversa real num Zetel vazio; resultado no handoff.

## Testes
Teste de UI/E2E não-live: abrir, ver o campo de mensagem, voltar.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; verificação no
navegador.

## Escopo
`components/ZetelWorkspace.tsx`, `components/ChatGptStudyCard.tsx`, testes.

## Riscos
`ChatPanel` supor leitura montada → foco nulo já é caso coberto; testar.
