---
id: "003"
title: "Buscar compartilhamento e destilar relatorio pela IA"
status: DONE
blocked_by: ["002"]
writer: null
reviewer: null
commit: null
push: null
review_result: NOT_REQUIRED
handoff: null
execution_profile: FULL
profile_justification: "Requisicao externa a partir do servidor (SSRF, limites, timeout) e envio de conteudo privado ao OpenRouter."
validation: PASS
validated_at: "2026-12-07T20:55:38.034Z"
---

## Objetivo
Dado o uuid, buscar a conversa com segurança e obter da IA um Relatório Zetel
válido, sem gravar nada.

## Perfil planejado
`FULL`: requisição externa a partir do servidor (SSRF, limites, timeout).

## Criterios de aceitacao
- `fetchSharedConversation(uuid, fetchImpl)` monta a URL fixa, sem cookies,
  timeout 20 s, sem redirect para outro host, ≤ 20 MB, só JSON com
  `mapping` ou `linear_conversation`; `not_found` e `fetch_failed` (RF2).
- `distillConversation(...)` monta prompt (instrução D3 com slug, título,
  data, transcrição em `<fonte>` neutralizada), chama `requestJson` em modo
  texto com `curation_model`, valida com `parseReport`; uma nova tentativa
  com o motivo; depois `distill_failed` (RF4).
- Logs só com contagens (RNF2).

## Testes
`fetch` e OpenRouter mockados: 200 válido, 404, 500, HTML, corpo acima do
teto, redirect para outro host, timeout; resposta válida, inválida uma vez e
depois válida, inválida duas vezes. Nenhum teste acessa chatgpt.com.

## Gates
FULL: `pnpm test:ci`, `pnpm typecheck`, `pnpm build`, `pnpm test:coverage`,
`git diff --check`.

## Escopo
`lib/chatgpt-share-fetch.ts`, `lib/conversation-distill.ts`, testes.

## Riscos
IA inventar conteúdo → instrução "registre fielmente"; curadoria humana
filtra; validação real na 005.
