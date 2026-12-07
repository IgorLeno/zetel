---
id: "005"
title: "UI de importacao e validacao humana"
status: DRAFT
blocked_by: ["004"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
O Igor importa uma conversa real de estudo colando o link de
compartilhamento, cura o relatório destilado e vê a conversa no
`CONTEXTO.md`.

## Perfil planejado
`STANDARD`. UI sobre rota existente.

## Criterios de aceitacao
- Cartão "Estudar com o ChatGPT" e Fontes: campo "Link de compartilhamento
  do ChatGPT" + "Importar conversa", resultado legível (RF7), atalho para
  Curadoria e aviso de privacidade (RNF1).
- `docs/CHATGPT_REPORT_TEMPLATE.md` ganha seção "Importar pelo link de
  compartilhamento".
- Validação humana: uma conversa real de voz importada, relatório revisado
  pelo Igor quanto a fidelidade, candidatos curados e listados no
  `CONTEXTO.md`; resultado registrado no handoff.

## Testes
E2E não-live com rota mockada: colar link, importar, ver resultado.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`.

## Escopo
Componentes do cartão/Fontes, docs, teste E2E não-live.

## Riscos
Endpoint mudar entre a 004 e a validação → `fetch_failed` claro e decisão
com o Igor.
