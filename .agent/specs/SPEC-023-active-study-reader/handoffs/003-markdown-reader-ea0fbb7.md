---
task_id: "003"
delivery_commit: ea0fbb7
remote: "origin/main"
closed_at: 2026-12-29
---

# Handoff 003 — Ler Markdown na tela

- STANDARD, uma revisão PASS sem bloqueio; focados, E2E do curador, test:ci,
  typecheck e diff-check PASS.
- Entregue: `components/reader/`, `view=leitor`, botão **Ler**, preferências em
  cookie e `e2e/curator/reader.spec.ts`.
- Achados F001, F003, F004, F005, F006 e F007 da revisão: commit de seguimento.

## Portão humano

- A 004 só começa depois de o Igor conferir o alinhamento num Markdown real.

## Limites conhecidos

- F002: URL longa partida em várias linhas é medida só na primeira; o resto pode
  ficar sem faixa. Medido: 2 de 1.559 linhas a 390 px, nenhuma a 1280 px.
- `lib/sanitize.ts` remove o `<svg>` do KaTeX: raiz e acentos largos perdem o
  sinal. Anterior a esta tarefa; decisão do Igor.
- Link para título de outra seção não faz nada.
- `split` aceita 0,2 a 0,8; a tarefa 012 pede 0,3 a 0,8. Ajustar lá.
