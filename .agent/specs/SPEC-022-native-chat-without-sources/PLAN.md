# Plano: Conversar com o Zetel sem fontes

## Arquitetura
Ver `SPEC.md` (D1–D4). Em divergência, a SPEC prevalece. Servidor: só uma
linha de prompt quando o turno não tem material. Tela: ramo sem fontes do
`ZetelWorkspace` ganha o chat interno sob demanda, como o `LeituraPanel` já
faz no layout com fontes.

## Etapas de implementacao
1. 001 — Chat sem fontes no servidor: teste de integração da rota com Zetel
   vazio + linha de RF2 em `lib/chat-prompt.ts`.
2. 002 — Tela: botão "Conversar com o Zetel", `ChatPanel` sob demanda no
   layout sem fontes, voltar ao cartão; teste de UI/E2E não-live e validação
   humana.

## Interfaces e dados
- Sem rota, tabela, setting ou migration novos.
- `ChatGptStudyCard`: `onUseInternalChat` e rótulo conforme haja fontes.
- `ZetelWorkspace`: estado `centerView` no ramo sem fontes.

## Estrategia de testes
RED primeiro em 001 (integração + unit do prompt) e em 002 (UI). OpenRouter
sempre mockado. Regressão do chat e do curador.

## Rollout e rollback
Aditivo; rollback = remover o botão.

## Verificacao
- 001: focados, `pnpm test:ci`, `pnpm typecheck`, `git diff --check`.
- 002: focados, `pnpm typecheck`, `git diff --check`, verificação no
  navegador e validação humana (uma conversa real num Zetel vazio).
