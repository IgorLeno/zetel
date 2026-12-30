---
id: "006"
title: "Formato e validação do roteiro"
status: SESSION_CLOSED
blocked_by: ["005"]
writer: null
reviewer: null
commit: d4f4a93
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/006-study-script-d4f4a93.md
execution_profile: STANDARD
profile_justification: "Leitura e validacao de JSON do vault, sem banco nem servir arquivos; perfil planejado."
validation: PASS
validated_at: "2026-12-30T17:00:59.539Z"
---

## Objetivo
Definir, validar e ancorar o roteiro de estudo.

Passos, interfaces e valores exatos: "Tarefa 6" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Trecho repetido ou hifenizado vai ao lugar certo.
- Trecho perdido não aparece e gera aviso.
- Roteiro inválido não impede a leitura.
- Gabarito não vai ao navegador.

## Testes
Os testes listados na "Tarefa 6" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 6".

## Riscos
Mudar a seleção de PDF ao extrair a comparação → testes atuais de foco seguem verdes.
