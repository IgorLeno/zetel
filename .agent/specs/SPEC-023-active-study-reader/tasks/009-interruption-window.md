---
id: "009"
title: "Janela de interrupção"
status: DONE
blocked_by: ["008"]
writer: null
reviewer: null
commit: null
push: null
review_result: PASS
handoff: null
execution_profile: STANDARD
profile_justification: "Tela nova sobre a leitura, sem banco nem servir arquivos; perfil planejado."
validation: PASS
validated_at: "2026-12-30T18:53:58.090Z"
---

## Objetivo
Interromper a leitura com perguntas e definições numa janela sobre o texto.

Passos, interfaces e valores exatos: "Tarefa 9" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- A leitura para e só volta por ação do Igor.
- Pular é sempre possível; texto digitado não se perde sem aviso.
- Igor aprova a aparência em tema claro e escuro.

## Testes
Os testes listados na "Tarefa 9" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 9".

## Riscos
Interrupções cansarem → três níveis de frequência e pulo livre.
