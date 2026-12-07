---
id: "002"
title: "Transcricao deterministica da conversa"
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
Uma conversa do export vira transcrição Markdown determinística do ramo
ativo, sem I/O.

## Perfil planejado
`STANDARD`, até uma revisão `engineering-quality`. Módulo puro novo.

## Criterios de aceitacao
- `parseConversationLink(url)` → `{ ok: true, id }` ou
  `{ ok: false, reason: invalid_link | share_link_unsupported }` (RF2).
- `linearize(conversation)` segue `current_node` → raiz por `parent`;
  ciclo ou pai ausente encerram sem erro.
- `renderTranscript(conversation)` → `{ markdown, imageRefs, counts }` com
  frontmatter `zetel_transcript: 1` e blocos `## Igor` / `## ChatGPT` (RF4).
- Sistema, ocultas, ferramenta sem mídia e tipos desconhecidos omitidos e
  contados; mesma entrada → mesmo Markdown.
- Transcrição > 1 MB cortada com marcador e contagem (RNF4).

## Testes
Unit com a fixture da 001 e variações em memória (branch, ciclo, tipo
desconhecido, link de Project, share, query/hash).

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
`lib/chatgpt-export.ts`, `tests/unit/chatgpt-export.test.ts`.

## Riscos
Formato muda → omitir e contar em vez de falhar.
