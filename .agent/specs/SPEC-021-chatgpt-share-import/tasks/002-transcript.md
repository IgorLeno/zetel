---
id: "002"
title: "Transcricao em memoria do ramo ativo"
status: DONE
blocked_by: ["001"]
writer: null
reviewer: null
commit: null
push: null
review_result: NOT_REQUIRED
handoff: null
execution_profile: STANDARD
profile_justification: "Modulo puro novo (lib/chatgpt-share.ts) com testes unitarios; sem I/O, persistencia, banco ou seguranca de runtime."
validation: PASS
validated_at: "2026-12-07T20:43:24.647Z"
---

## Objetivo
O JSON de compartilhamento vira texto determinístico do ramo ativo, sem I/O,
pronto para ser destilado.

## Perfil planejado
`STANDARD`, até uma revisão `engineering-quality`. Módulo puro novo.

## Criterios de aceitacao
- `parseShareLink(url)` → `{ ok: true, id }` ou
  `{ ok: false, reason: invalid_link | private_link }` (RF1).
- `activeBranch(conversation)` usa `linear_conversation` e cai para
  `current_node` → raiz por `parent`; ciclo ou pai ausente encerram sem erro.
- `renderTranscript(conversation)` → `{ text, counts }` com falas `Igor:` /
  `ChatGPT:`, voz como texto e marcadores `[imagem N]` (RF3).
- Omitidos (sistema, ocultas, raciocínio, código, tipos desconhecidos)
  contados; mesma entrada → mesmo texto.
- Acima de 400 000 caracteres mantém o fim da conversa e marca o corte
  (RNF4).

## Testes
Unit com a fixture da 001 e variações em memória (sem `linear_conversation`,
ciclo, tipo desconhecido, links válidos/privados/lixo/host parecido, corte).

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
`lib/chatgpt-share.ts`, `tests/unit/chatgpt-share.test.ts`.

## Riscos
Formato muda → omitir e contar em vez de falhar.
