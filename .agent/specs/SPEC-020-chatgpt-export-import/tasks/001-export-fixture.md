---
id: "001"
title: "Fixture real do export e campos confirmados"
status: IN_PROGRESS
blocked_by: []
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
execution_profile: FAST
profile_justification: "So fixture anonimizada e documentacao em ARCHITECTURE.md; sem codigo de produto, banco ou seguranca de runtime."
---

## Objetivo
Saber, com um export real do Igor, como a conversa, as falas de voz e as
imagens aparecem, antes de escrever parser.

## Perfil planejado
`FAST`. Só fixture e documentação; sem código de produto.

## Criterios de aceitacao
- Igor gera o export e extrai numa pasta local fora do repositório.
- Agente lê só a conversa indicada pelo Igor (link `/c/<id>`) e registra:
  nome(s) dos arquivos `conversations*.json`, campos de id, `mapping`,
  `current_node`, papéis, tipos de conteúdo (texto, voz, imagem), como a
  imagem aponta para o arquivo na pasta.
- Fixture anonimizada mínima em `tests/fixtures/chatgpt-export/` com uma
  conversa contendo texto, fala de voz (se existir), imagem PNG pequena e um
  branch editado; nenhum texto real do Igor.
- Campos confirmados descritos em `.agent/ARCHITECTURE.md` (seção Curador).
- D4 decidida e registrada no handoff se o export não trouxer a voz.

## Testes
Nenhum teste novo; a fixture é consumida pela 002.

## Gates
FAST: conferência da fixture (JSON válido, sem dados reais) e
`git diff --check`.

## Escopo
`tests/fixtures/chatgpt-export/`, `.agent/ARCHITECTURE.md`.

## Riscos
Dados privados vazarem para o Git → fixture escrita à mão a partir da
estrutura, nunca copiada; revisão do Igor antes do commit.
