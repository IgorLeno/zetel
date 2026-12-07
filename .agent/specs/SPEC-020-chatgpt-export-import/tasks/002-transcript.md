---
id: "002"
title: "Transcricao em memoria do ramo ativo"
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
Uma conversa do export vira texto determinístico do ramo ativo, sem I/O,
pronto para ser destilado.

## Perfil planejado
`STANDARD`, até uma revisão `engineering-quality`. Módulo puro novo.

## Criterios de aceitacao
- `parseConversationLink(url)` → `{ ok: true, id }` ou
  `{ ok: false, reason: invalid_link | share_link_unsupported }` (RF2),
  aceitando link de Project `/g/<projeto>/c/<uuid>`.
- `linearize(conversation)` segue `current_node` → raiz por `parent`;
  ciclo ou pai ausente encerram sem erro.
- `renderTranscript(conversation, imageNames)` → `{ text, imageRefs, counts }`
  com falas `Igor:` / `ChatGPT:` e marcadores `[imagem: <nome>]` (RF4).
- Sistema, ocultas, ferramenta sem mídia e tipos desconhecidos omitidos e
  contados; mesma entrada → mesmo texto.
- Acima de 400 000 caracteres mantém o fim da conversa e marca o corte
  (RNF4).

## Testes
Unit com a fixture da 001 e variações em memória (branch, ciclo, tipo
desconhecido, link de Project, share, query/hash, corte).

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
`lib/chatgpt-export.ts`, `tests/unit/chatgpt-export.test.ts`.

## Riscos
Formato muda → omitir e contar em vez de falhar.
