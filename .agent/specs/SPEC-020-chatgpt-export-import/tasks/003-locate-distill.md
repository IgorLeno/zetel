---
id: "003"
title: "Localizar no export e destilar relatorio pela IA"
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
Dado pasta do export e id, achar a conversa e obter da IA um Relatório Zetel
válido, sem gravar nada.

## Perfil planejado
`STANDARD`, até uma revisão. Sem persistência; leitura de caminhos reusa as
regras de `channel-inbox`. Eleva para FULL se precisar de regra de caminho
nova.

## Criterios de aceitacao
- `locateConversation(dir, id)` lê `conversations.json` ou
  `conversations-*.json` em ordem de nome; `not_in_export` e
  `export_too_large` (RF3, RNF4); só retorna a conversa pedida.
- Imagens da conversa resolvidas na pasta com `detectImageType`/limites da
  SPEC-018, sem symlink; nomes seguros atribuídos pelo Zetel.
- `distillConversation(...)` monta prompt (instrução D3 com slug, data, lista
  fechada de imagens, transcrição em `<fonte>` neutralizada), chama
  `requestJson` em modo texto com `curation_model`, valida com `parseReport`,
  remove imagens fora da lista e contadas; uma nova tentativa com o motivo;
  depois `distill_failed` (RF5).
- Logs só com contagens (RNF2).

## Testes
Unit/integração com pasta temporária + fixture e OpenRouter mockado: resposta
válida, inválida uma vez e depois válida, inválida duas vezes, imagem fora da
lista, conversa ausente, arquivo acima do teto, symlink fora recusado.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
`lib/chatgpt-export-locate.ts`, `lib/conversation-distill.ts`, testes.

## Riscos
IA inventar conteúdo → instrução "registre fielmente"; curadoria humana
filtra; validação real na 005.
