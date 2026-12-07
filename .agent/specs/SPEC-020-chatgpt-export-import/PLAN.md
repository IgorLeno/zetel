# Plano: Importar conversa do ChatGPT pelo export de dados

## Arquitetura
Ver `SPEC.md` (Arquitetura, D1–D6). Em divergência, a SPEC prevalece.
Entrada nova (link + pasta do export) desemboca no mesmo núcleo de importação
da SPEC-018: material via `addFile`, imagens no vault, linha em
`channel_imports`, curadoria e `CONTEXTO.md` inalterados.

## Etapas de implementacao
1. 001 — Igor gera e extrai um export real; agente cria fixture anonimizada
   mínima (uma conversa com texto, voz, imagem e branch editado) em
   `tests/fixtures/chatgpt-export/` e registra os campos confirmados em
   `.agent/ARCHITECTURE.md`. Decide D4.
2. 002 — `lib/chatgpt-export.ts` puro: link, ramo ativo, transcrição.
3. 003 — Localizar no export, setting `chatgpt_export_dir`, extração do
   núcleo de `importOne`, rota de importação, `readReport` por subpasta.
4. 004 — UI (campo + botão no cartão e em Fontes), docs de uso e validação
   humana com uma conversa real de estudo.

## Interfaces e dados
- Setting: `chatgpt_export_dir` (string, caminho absoluto validado).
- Rota: `POST /api/zetels/[id]/conversations/import` `{ link: string }` →
  `200 { status: 'imported'|'unchanged'|'new_version', counts }`,
  `400 { reason: 'invalid_link'|'share_link_unsupported' }`,
  `404 { reason: 'not_in_export' }`, `409 { reason: 'export_not_configured' }`,
  `413 { reason: 'export_too_large' }`.
- Vault: `<vault>/zetels/<slug>/arquivos/conversas/`,
  `<vault>/zetels/<slug>/imagens/conversas/`.
- Banco: sem migration; `zetel_files.source_kind = 'chatgpt_conversation'`,
  `channel_imports.channel_path = 'chatgpt:<uuid>'`.

## Estrategia de testes
RED primeiro em 002 e 003 com a fixture da 001. Regressão: suíte do curador
(SPEC-018) sem mudança de teste.

## Rollout e rollback
Aditivo; sem setting nada aparece além de "Configurar export". Rollback =
esconder UI; materiais importados permanecem.

## Verificacao
- 002: `pnpm exec vitest run tests/unit/chatgpt-export.test.ts`, typecheck.
- 003: FULL — `pnpm test:ci`, `pnpm typecheck`, `pnpm build`,
  `pnpm test:coverage`, `git diff --check`.
- 004: focados + validação humana: conversa real importada, curada e listada
  no `CONTEXTO.md`.
