---
id: "003"
title: "Importar conversa do export para o Zetel"
status: DRAFT
blocked_by: ["002"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Link colado vira material versionado do Zetel, com imagens, pela mesma
transação da SPEC-018, sem tocar outras conversas do export.

## Perfil planejado
`FULL`: persistência no vault e SQLite, validação de caminho, dados privados.

## Criterios de aceitacao
- Setting `chatgpt_export_dir` validado como `channel_dir` (RF1).
- Localização em `conversations*.json` por id; `not_in_export` e
  `export_too_large` (RF3, RNF4).
- Imagens resolvidas na pasta com `detectImageType`/limites da SPEC-018;
  ausentes viram marcador (RF5).
- Núcleo de `importOne` extraído e parametrizado por subpasta/`source_kind`;
  relatórios seguem idênticos (RF6).
- `readReport` da curadoria resolve `arquivos/conversas/` (RF7).
- Rota `POST /api/zetels/[id]/conversations/import` com respostas do PLAN.
- Logs só com IDs internos e contagens (RNF2).

## Testes
Integração com pasta temporária + fixture: importa, reimporta igual
(`unchanged`), conversa maior (`new_version`, anterior `superseded`), só a
conversa pedida gravada, symlink fora recusado, curadoria mockada sobre a
transcrição, rota same-origin. Regressão da suíte SPEC-018.

## Gates
FULL: `pnpm test:ci`, `pnpm typecheck`, `pnpm build`, `pnpm test:coverage`,
`git diff --check`.

## Escopo
`lib/chatgpt-export-locate.ts`, `lib/report-import-service.ts`,
`lib/curation-service.ts`, `lib/settings.ts`,
`app/api/zetels/[id]/conversations/import/route.ts`, testes.

## Riscos
Refator de `importOne` quebrar relatório → suíte SPEC-018 sem mudança de
teste é critério de aceite.
