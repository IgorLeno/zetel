---
id: "004"
title: "Importar relatorio destilado no Zetel"
status: DONE
blocked_by: ["003"]
writer: null
reviewer: null
commit: null
push: null
review_result: NOT_REQUIRED
handoff: null
execution_profile: FULL
profile_justification: "Persistencia no vault e SQLite via nucleo de importacao da SPEC-018 e rota nova com dados privados."
validation: PASS
validated_at: "2026-12-07T21:03:24.911Z"
---

## Objetivo
Link colado vira relatório versionado do Zetel pela mesma transação da
SPEC-018, sem persistir a conversa bruta.

## Perfil planejado
`FULL`: persistência no vault e SQLite, dados privados.

## Criterios de aceitacao
- Núcleo de `importOne` exposto para relatório já parseado com
  `channel_path`, `content_hash` e `source_kind` informados; inbox segue
  idêntico (RF6).
- Identidade `chatgpt-share:<uuid>` + sha256 da transcrição: mesmo hash →
  `unchanged` sem chamar a IA; hash novo → `new_version` e anterior
  `superseded` (D6 SPEC-018).
- `no_api_key` verificado antes de buscar.
- Rota `POST /api/zetels/[id]/conversations/import` com respostas do PLAN.
- Texto da conversa ausente de vault, SQLite e logs (RNF1).

## Testes
Integração com `fetch` e OpenRouter mockados: importa, reimporta igual sem
chamada à IA, conversa maior gera versão, `distill_failed` não grava nada,
`no_api_key`, busca pelo texto da conversa no vault/DB/logs vazia, curadoria
mockada sobre o relatório, rota same-origin. Regressão da suíte SPEC-018.

## Gates
FULL: `pnpm test:ci`, `pnpm typecheck`, `pnpm build`, `pnpm test:coverage`,
`git diff --check`.

## Escopo
`lib/report-import-service.ts`,
`app/api/zetels/[id]/conversations/import/route.ts`, testes.

## Riscos
Refator de `importOne` quebrar relatório → suíte SPEC-018 sem mudança de
teste é critério de aceite.
