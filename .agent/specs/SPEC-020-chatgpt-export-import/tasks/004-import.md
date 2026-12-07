---
id: "004"
title: "Importar relatorio destilado no Zetel"
status: DRAFT
blocked_by: ["003"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Link colado vira relatório versionado do Zetel, com imagens citadas, pela
mesma transação da SPEC-018, sem persistir a transcrição.

## Perfil planejado
`FULL`: persistência no vault e SQLite, dados privados.

## Criterios de aceitacao
- Setting `chatgpt_export_dir` validado como `channel_dir` (RF1).
- Núcleo de `importOne` exposto para relatório já parseado com
  `channel_path`, `content_hash` e `source_kind` informados; inbox segue
  idêntico (RF7).
- Identidade `chatgpt:<uuid>` + sha256 da transcrição: mesmo hash →
  `unchanged` sem chamar a IA; hash novo → `new_version` e anterior
  `superseded` (D6 SPEC-018).
- Rota `POST /api/zetels/[id]/conversations/import` com respostas do PLAN.
- Texto da transcrição ausente de vault, SQLite e logs (RNF1).

## Testes
Integração com pasta temporária + fixture + OpenRouter mockado: importa,
reimporta igual sem chamada à IA, conversa maior gera versão,
`distill_failed` não grava nada, `no_api_key`, `export_not_configured`,
busca pelo texto da transcrição no vault/DB/logs vazia, curadoria mockada
sobre o relatório, rota same-origin. Regressão da suíte SPEC-018.

## Gates
FULL: `pnpm test:ci`, `pnpm typecheck`, `pnpm build`, `pnpm test:coverage`,
`git diff --check`.

## Escopo
`lib/report-import-service.ts`, `lib/settings.ts`,
`app/api/zetels/[id]/conversations/import/route.ts`, testes.

## Riscos
Refator de `importOne` quebrar relatório → suíte SPEC-018 sem mudança de
teste é critério de aceite.
