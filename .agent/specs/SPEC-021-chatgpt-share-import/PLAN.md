# Plano: Importar conversa do ChatGPT pelo link de compartilhamento

## Arquitetura
Ver `SPEC.md` (Arquitetura, D1–D7). Em divergência, a SPEC prevalece.
Link `/share/<uuid>` → `GET backend-api/share/<uuid>` → transcrição em
memória → IA destila Relatório Zetel (formato D3) → `parseReport` → núcleo
de importação da SPEC-018 (material + `channel_imports`). Curadoria e
`CONTEXTO.md` inalterados. JSON e transcrição brutos nunca são persistidos.

## Etapas de implementacao
1. 001 — Fixture anonimizada mínima escrita à mão a partir da estrutura do
   JSON real (texto, voz `in`/`out`, imagem, oculta, `thoughts`, branch) em
   `tests/fixtures/chatgpt-share/`; campos confirmados em
   `.agent/ARCHITECTURE.md` (seção Curador).
2. 002 — `lib/chatgpt-share.ts` puro: link, ramo ativo, transcrição.
3. 003 — `lib/chatgpt-share-fetch.ts` e `lib/conversation-distill.ts`;
   sem persistência.
4. 004 — Núcleo de `importOne` exposto, rota de importação com identidade
   pelo hash da transcrição.
5. 005 — UI (campo + botão no cartão e em Fontes, aviso de privacidade),
   docs de uso e validação humana com uma conversa real de estudo.

## Interfaces e dados
- Rota: `POST /api/zetels/[id]/conversations/import` `{ link: string }` →
  `200 { status: 'imported'|'unchanged'|'new_version', counts }`,
  `400 { reason: 'invalid_link'|'private_link' }`,
  `404 { reason: 'not_found' }`,
  `409 { reason: 'no_api_key' }`,
  `502 { reason: 'fetch_failed'|'distill_failed' }`.
- Modelo da destilação = `curation_model` existente.
- Vault: relatório em `<vault>/zetels/<slug>/arquivos/relatorios/`.
- Banco: sem migration; `zetel_files.source_kind = 'chatgpt_share'`,
  `channel_imports.channel_path = 'chatgpt-share:<uuid>'`,
  `channel_imports.content_hash` = sha256 da transcrição.

## Estrategia de testes
RED primeiro em 002–004 com a fixture da 001; `fetch` e OpenRouter sempre
mockados; nenhum teste acessa chatgpt.com. Regressão: suíte do curador
(SPEC-018) sem mudança de teste. Teste dedicado garante que o texto da
conversa não aparece em vault, SQLite nem logs.

## Rollout e rollback
Aditivo, sem migration nem setting. Rollback = esconder UI; relatórios
importados permanecem.

## Verificacao
- 002: focados, `pnpm typecheck`, `git diff --check`.
- 003, 004: FULL — `pnpm test:ci`, `pnpm typecheck`, `pnpm build`,
  `pnpm test:coverage`, `git diff --check`.
- 005: focados + validação humana: conversa real importada como relatório,
  revisada quanto a fidelidade, curada e listada no `CONTEXTO.md`.
