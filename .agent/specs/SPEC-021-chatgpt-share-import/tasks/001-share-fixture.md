---
id: "001"
title: "Fixture anonimizada do JSON de compartilhamento"
status: DONE
blocked_by: []
writer: null
reviewer: null
commit: null
push: null
review_result: NOT_REQUIRED
handoff: null
execution_profile: FAST
profile_justification: "So fixture anonimizada escrita a mao e documentacao em ARCHITECTURE.md; sem codigo de produto, banco ou seguranca de runtime."
validation: PASS
validated_at: "2026-12-07T20:38:44.284Z"
---

## Objetivo
Ter uma fixture pequena, sem dados reais, com a estrutura confirmada do JSON
de `backend-api/share/<uuid>`, para as tarefas seguintes testarem sem rede.

## Perfil planejado
`FAST`. Só fixture e documentação; sem código de produto.

## Criterios de aceitacao
- `tests/fixtures/chatgpt-share/conversation.json` escrito à mão, sem texto
  do Igor, com: `title`, `create_time`, `mapping`, `current_node`,
  `linear_conversation`; mensagens `system`, oculta, `user` texto, `user`
  voz (`audio_transcription` `direction: in`), `assistant` voz (`out`),
  `assistant` `thoughts`/`reasoning_recap`, `tool` com `image_asset_pointer`
  e um branch fora do ramo ativo.
- Campos confirmados descritos em `.agent/ARCHITECTURE.md` (seção Curador),
  incluindo a data do teste e que o endpoint é interno.

## Testes
Nenhum teste novo; a fixture é consumida pela 002.

## Gates
FAST: fixture é JSON válido e sem dados reais; `git diff --check`.

## Escopo
`tests/fixtures/chatgpt-share/`, `.agent/ARCHITECTURE.md`.

## Riscos
Dados privados vazarem para o Git → fixture escrita à mão a partir da
estrutura, nunca copiada do JSON real.
