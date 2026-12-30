---
task_id: "008"
delivery_commit: a3f5805
remote: "origin/main"
closed_at: 2026-12-30
---

# Handoff 008 — Respostas e avaliação

- STANDARD, uma revisão; focados, test:ci, typecheck e diff-check PASS. OpenRouter sempre
  simulada: a qualidade do prompt com modelo real não foi testada.
- Entregue: `lib/study-flow.ts` (`dueCues`, `openConcepts`, `pendingRetry`),
  `lib/study-coach.ts` (`evaluateAnswer`), `POST .../answers` e `answers` no GET.

## Regras decididas na execução

- Segundo `answer` durante a avaliação entra na primeira: uma chamada, uma linha.
- Tentativa 2 sem resposta na 1 dá 409; `correct` sem resposta dá 409.
- Cada conceito volta uma vez só, ainda que outra pergunta dele também dê errado.

## Limites conhecidos

- Resposta fica presa ao `id` do item: revisão do roteiro que reaproveita um `id` para
  outra pergunta mantém a resposta antiga.
- A proteção de clique duplo vale por processo do servidor.
- Trocar o resultado depois de um tempo recomeça a espera de duas interrupções.
- Tarefa 9: passar a `pendingRetry` só respostas de itens que ainda estão em `script.cues`.
