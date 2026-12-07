# Plano: Importar conversa do ChatGPT pelo export de dados

## Arquitetura
Ver `SPEC.md` (Arquitetura, D1–D7). Em divergência, a SPEC prevalece.
Link + pasta do export → transcrição em memória → IA destila Relatório Zetel
(formato D3) → `parseReport` → núcleo de importação da SPEC-018 (material,
imagens citadas, `channel_imports`). Curadoria e `CONTEXTO.md` inalterados.
A transcrição bruta nunca é persistida.

## Etapas de implementacao
1. 001 — Igor gera e extrai um export real; agente cria fixture anonimizada
   mínima (uma conversa com texto, voz, imagem e branch editado) em
   `tests/fixtures/chatgpt-export/` e registra os campos confirmados em
   `.agent/ARCHITECTURE.md`. Decide D4.
2. 002 — `lib/chatgpt-export.ts` puro: link, ramo ativo, transcrição em texto.
3. 003 — `lib/chatgpt-export-locate.ts` (achar conversa e imagens na pasta) e
   `lib/conversation-distill.ts` (prompt, IA, `parseReport`, nova tentativa);
   sem persistência.
4. 004 — Setting `chatgpt_export_dir`, núcleo de `importOne` exposto, rota de
   importação com identidade pelo hash da transcrição.
5. 005 — UI (campo + botão no cartão e em Fontes), docs de uso e validação
   humana com uma conversa real de estudo.

## Interfaces e dados
- Setting: `chatgpt_export_dir` (string, caminho absoluto validado); modelo
  da destilação = `curation_model` existente.
- Rota: `POST /api/zetels/[id]/conversations/import` `{ link: string }` →
  `200 { status: 'imported'|'unchanged'|'new_version', counts }`,
  `400 { reason: 'invalid_link'|'share_link_unsupported' }`,
  `404 { reason: 'not_in_export' }`,
  `409 { reason: 'export_not_configured'|'no_api_key' }`,
  `413 { reason: 'export_too_large' }`,
  `502 { reason: 'distill_failed' }`.
- Vault: relatório em `<vault>/zetels/<slug>/arquivos/relatorios/`, imagens
  citadas em `<vault>/zetels/<slug>/imagens/relatorios/` (iguais à SPEC-018).
- Banco: sem migration; `zetel_files.source_kind = 'chatgpt_conversation'`,
  `channel_imports.channel_path = 'chatgpt:<uuid>'`,
  `channel_imports.content_hash` = sha256 da transcrição.

## Estrategia de testes
RED primeiro em 002–004 com a fixture da 001; OpenRouter sempre mockado.
Regressão: suíte do curador (SPEC-018) sem mudança de teste. Teste dedicado
garante que o texto da transcrição não aparece em vault, SQLite nem logs.

## Rollout e rollback
Aditivo; sem setting nada aparece além de "Configurar export". Rollback =
esconder UI; relatórios importados permanecem.

## Verificacao
- 002, 003: focados, `pnpm typecheck`, `git diff --check`.
- 004: FULL — `pnpm test:ci`, `pnpm typecheck`, `pnpm build`,
  `pnpm test:coverage`, `git diff --check`.
- 005: focados + validação humana: conversa real importada como relatório,
  curada e listada no `CONTEXTO.md`.
